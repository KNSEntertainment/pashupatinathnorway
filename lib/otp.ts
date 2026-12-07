import crypto from 'crypto';
import { Twilio } from 'twilio';
import connectDB from '@/lib/mongodb';
import PhoneOTP from '@/models/PhoneOTP.Model';
import { extractNorwegianPhoneDigits, formatNorwegianPhoneNumber } from '@/lib/phone';

export { formatNorwegianPhoneNumber };

const accountSid = process.env.TWILIO_ACCOUNT_SID;
const authToken = process.env.TWILIO_AUTH_TOKEN;
const twilioPhoneNumber = process.env.TWILIO_PHONE_NUMBER;

const twilioClient = accountSid && authToken && accountSid.startsWith('AC') ? new Twilio(accountSid, authToken) : null;

export interface OTPOptions {
  purpose?: string;
  message?: string;
}

function buildOtpScopeQuery(formattedPhone: string, purpose: string) {
  if (purpose === 'general') {
    return {
      phoneNumber: formattedPhone,
      $or: [{ purpose: 'general' }, { purpose: { $exists: false } }],
    };
  }
  return {
    phoneNumber: formattedPhone,
    purpose,
  };
}

export function generateOTP(): string {
  return crypto.randomInt(1000, 10000).toString();
}

export async function sendOTP(phoneNumber: string, options: OTPOptions = {}): Promise<{ success: boolean; error?: string }> {
  try {
    if (!phoneNumber) {
      return { success: false, error: 'Phone number is required' };
    }

    // Validate phone number format (8 digits for Norwegian numbers, with optional +47/47/0047 prefix)
    const norwegianDigits = extractNorwegianPhoneDigits(phoneNumber);
    if (!norwegianDigits) {
      return { success: false, error: 'Invalid Norwegian phone number. Must be 8 digits.' };
    }

    const purpose = options.purpose || 'general';
    const formattedPhone = formatNorwegianPhoneNumber(norwegianDigits);
    const scopeQuery = buildOtpScopeQuery(formattedPhone, purpose);
    const otp = generateOTP();
    const expiresAt = new Date(Date.now() + 5 * 60 * 1000); // 5 minutes

    // Check Twilio configuration
    if (!accountSid || !authToken || !twilioPhoneNumber) {
      return { success: false, error: 'Twilio credentials not configured' };
    }

    // Validate Account SID format
    if (!accountSid.startsWith('AC')) {
      return { success: false, error: 'Invalid Twilio Account SID format' };
    }

    if (!twilioClient) {
      return { success: false, error: 'Twilio client not initialized' };
    }

    // Connect to database, enforce 60-second cooldown per phone/purpose, and store OTP in MongoDB
    await connectDB();
    const recentOtp = await PhoneOTP.findOne(scopeQuery).sort({ createdAt: -1 }).lean<{ createdAt?: Date } | null>();
    if (recentOtp?.createdAt && Date.now() - new Date(recentOtp.createdAt).getTime() < 60 * 1000) {
      return { success: false, error: 'Please wait 60 seconds before requesting another verification code.' };
    }
    await PhoneOTP.deleteMany(scopeQuery);
    await PhoneOTP.create({
      phoneNumber: formattedPhone,
      code: otp,
      expiresAt,
      attempts: 0,
      verified: false,
      purpose,
    });

    const smsBody = options.message
      ? `${options.message}: ${otp}`
      : `Your Pashupatinath Norway Temple verification code is: ${otp}`;

    // Send SMS via Twilio
    try {
      await twilioClient.messages.create({
        body: smsBody,
        from: twilioPhoneNumber,
        to: formattedPhone,
      });

      console.log(`OTP sent to ${formattedPhone} (purpose: ${purpose})`);
      return { success: true };
    } catch (twilioError: unknown) {
      console.error('Twilio SMS delivery failed:', twilioError);

      // Clean up the OTP record if SMS sending failed
      await PhoneOTP.deleteMany(scopeQuery);

      const err = twilioError as { code?: number; message?: string } | null;
      if (err?.code === 21608) {
        return {
          success: false,
          error: `Twilio Trial restriction: ${formattedPhone} is unverified. Add this number to Twilio Console (Verified Caller IDs) or upgrade your Twilio account to a paid plan.`,
        };
      }

      return {
        success: false,
        error: err?.message || 'Failed to send SMS via Twilio',
      };
    }
  } catch (error: unknown) {
    console.error('Error in sendOTP:', error);
    const err = error instanceof Error ? error.message : 'Failed to send OTP';
    return { success: false, error: err };
  }
}

export async function verifyOTP(phoneNumber: string, code: string, options: Pick<OTPOptions, 'purpose'> = {}): Promise<{ success: boolean; error?: string }> {
  const purpose = options.purpose || 'general';
  console.log("verifyOTP called for purpose:", purpose);
  
  if (!phoneNumber || !code) {
    return { success: false, error: 'Phone number and code are required' };
  }

  // Validate code format (4 digits)
  if (!/^\d{4}$/.test(code)) {
    return { success: false, error: 'Invalid verification code format (must be 4 digits)' };
  }

  const formattedPhone = formatNorwegianPhoneNumber(phoneNumber);
  const scopeQuery = buildOtpScopeQuery(formattedPhone, purpose);
  
  try {
    await connectDB();

    const stored = await PhoneOTP.findOne(scopeQuery);
    
    if (!stored) {
      return { success: false, error: 'No verification code found for this number or code expired. Please request a new one.' };
    }

    if (Date.now() > new Date(stored.expiresAt).getTime()) {
      await PhoneOTP.deleteMany(scopeQuery);
      return { success: false, error: 'Verification code has expired. Please request a new one.' };
    }

    if (stored.attempts >= 5) {
      await PhoneOTP.deleteMany(scopeQuery);
      return { success: false, error: 'Too many incorrect attempts. Please request a new verification code.' };
    }

    if (stored.code !== code) {
      stored.attempts += 1;
      await stored.save();
      return { success: false, error: 'Invalid verification code. Please check and try again.' };
    }

    console.log("OTP verification successful for", formattedPhone, "purpose:", purpose);
    // Clean up after successful verification
    await PhoneOTP.deleteMany(scopeQuery);
    return { success: true };
  } catch (error: unknown) {
    console.error('Error verifying OTP:', error);
    const err = error instanceof Error ? error.message : 'Database error verifying OTP';
    return { success: false, error: err };
  }
}
