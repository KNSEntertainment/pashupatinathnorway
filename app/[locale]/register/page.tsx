"use client";

import { useState, useEffect } from "react";
import { useSearchParams } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import EventRegistrationFlow from "@/components/EventRegistrationFlow";
import SectionHeader from "@/components/SectionHeader";
import { toast } from "react-hot-toast";
import QRCode from "qrcode";
import Image from "next/image";

interface RegistrationData {
  _id?: string;
  registrationId?: string;
  checkInToken?: string;
  emailSent?: boolean;
  eventId: string | { _id: string; eventname: string };
  name: string;
  email: string;
  attendeeCount: number;
  registrationType: string;
  paymentAmount?: number;
}

export default function RegisterPage() {
  const t = useTranslations("registration");
  const locale = useLocale();
  const searchParams = useSearchParams();
  const eventId = searchParams.get("eventId");
  const [isCompleted, setIsCompleted] = useState(false);
  const [registrationData, setRegistrationData] = useState<RegistrationData | null>(null);
  const [qrCodeUrl, setQrCodeUrl] = useState("");

  // Generate QR code when registration is completed
  useEffect(() => {
    if (isCompleted && registrationData) {
      generateQRCode();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isCompleted, registrationData]);

  const generateQRCode = async () => {
    try {
      const regId =
        registrationData?.registrationId ||
        (registrationData?._id ? `REG_${registrationData._id.toString().slice(-8)}` : "");
      const resolvedEventId =
        typeof registrationData?.eventId === "object"
          ? registrationData.eventId?._id
          : registrationData?.eventId;

      if (!regId) return;

      // Safe PII-free event pass QR payload
      const qrString = registrationData?.checkInToken
        ? JSON.stringify({
            type: "event_pass",
            registrationId: regId,
            eventId: resolvedEventId || "",
            token: registrationData.checkInToken,
          })
        : regId;

      const qrCodeDataUrl = await QRCode.toDataURL(qrString, {
        width: 240,
        margin: 2,
        color: {
          dark: "#1c1917",
          light: "#FFFFFF",
        },
      });

      setQrCodeUrl(qrCodeDataUrl);
    } catch (error) {
      console.error("Error generating QR code:", error);
    }
  };

  const handleRegistrationComplete = (registration: RegistrationData) => {
    setRegistrationData(registration);
    setIsCompleted(true);
    toast.success("Registration completed successfully!");
  };

  const handleCancel = () => {
    // Redirect back to events page or previous page
    window.history.back();
  };

  return (
    <div className="min-h-screen bg-stone-50/70 py-4 px-3 sm:py-8 sm:px-6 lg:py-12 lg:px-8">
      <div className="max-w-4xl mx-auto">
        {isCompleted ? (
          <div className="bg-white rounded-xl shadow-sm border border-stone-200 p-4 sm:p-8 text-center">
            <div className="w-14 h-14 sm:w-20 sm:h-20 bg-emerald-100 rounded-full flex items-center justify-center mx-auto mb-3 sm:mb-6">
              <svg className="w-7 h-7 sm:w-10 sm:h-10 text-emerald-700" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7"></path>
              </svg>
            </div>
            <h1 className="text-xl sm:text-3xl font-bold text-stone-900 mb-2 sm:mb-4">
              Registration Successful!
            </h1>
            <p className="text-stone-600 mb-4 sm:mb-8 text-sm sm:text-base">
              {registrationData?.emailSent
                ? `Thank you for registering. We have sent a confirmation email with your QR pass to ${registrationData.email}.`
                : "Thank you for registering. Please save or download your check-in QR pass below."}
            </p>
            
            <div className="bg-stone-50/70 border border-stone-200 rounded-lg p-4 sm:p-6 mb-4 sm:mb-8 text-left">
              <h3 className="text-base sm:text-lg font-semibold text-stone-900 mb-3 sm:mb-4">Registration Details</h3>
              <div className="space-y-2">
                <div className="flex flex-col sm:flex-row sm:justify-between gap-1">
                  <span className="text-stone-600 text-sm">Registration ID:</span>
                  <span className="font-medium text-sm sm:text-base sm:text-right tabular-nums text-stone-900">
                    {registrationData?.registrationId || 
                     (registrationData?._id ? `REG_${registrationData._id.toString().slice(-8)}` : 'N/A')}
                  </span>
                </div>
                <div className="flex flex-col sm:flex-row sm:justify-between gap-1">
                  <span className="text-stone-600 text-sm">Event:</span>
                  <span className="font-medium text-sm sm:text-base sm:text-right text-stone-900">
                    {typeof registrationData?.eventId === 'object' && registrationData.eventId?.eventname 
                      ? registrationData.eventId.eventname 
                      : 'Event'}
                  </span>
                </div>
                <div className="flex flex-col sm:flex-row sm:justify-between gap-1">
                  <span className="text-stone-600 text-sm">Attendees:</span>
                  <span className="font-medium text-sm sm:text-base sm:text-right tabular-nums text-stone-900">{registrationData?.attendeeCount || 1}</span>
                </div>
                <div className="flex flex-col sm:flex-row sm:justify-between gap-1">
                  <span className="text-stone-600 text-sm">Total Amount:</span>
                  <span className="font-medium text-sm sm:text-base sm:text-right tabular-nums text-stone-900">kr{registrationData?.paymentAmount || 0}</span>
                </div>
              </div>
            </div>

            {/* QR Code Section */}
            {qrCodeUrl && (
              <div className="bg-stone-50/70 border border-stone-200 rounded-lg p-4 sm:p-6 mb-4 sm:mb-8 text-center">
                <h3 className="text-base sm:text-lg font-semibold text-stone-900 mb-2 sm:mb-4">Check-in QR Code</h3>
                  <span className="text-sm text-stone-600 mb-3 sm:mb-4 block">
                  Scan this QR code at the event venue for quick check-in
                </span>
                <div className="flex justify-center mb-3 sm:mb-4">
                  <div className="bg-white p-3 sm:p-4 rounded-lg shadow-sm border border-stone-200">
                    <Image 
                      src={qrCodeUrl} 
                      alt="Registration QR Code" 
                      width={192}
                      height={192}
                      className="w-36 h-36 sm:w-48 sm:h-48"
                    />
                  </div>
                </div>
                <div className="mb-3">
                  <a
                    href={qrCodeUrl}
                    download={`event-pass-${registrationData?.registrationId || "ticket"}.png`}
                    className="inline-flex items-center justify-center px-4 py-2 rounded-lg border border-stone-200 bg-white text-sm font-medium text-stone-800 hover:bg-stone-100 transition-colors"
                  >
                    Download QR Pass
                  </a>
                </div>
                <p className="text-sm text-stone-500 px-2">
                  Save this QR code or take a screenshot for easy access at the event
                </p>
              </div>
            )}
            
            <div className="flex flex-col sm:flex-row gap-3 sm:gap-4 justify-center">
              <button
                onClick={() => window.location.href = `/${locale}/events`}
                className="w-full sm:w-auto h-11 bg-brand_secondary text-white px-5 rounded-lg hover:bg-red-800 transition-colors text-base font-medium"
              >
                {t("browse_more_events")}
              </button>
              <button
                onClick={() => window.location.href = `/${locale}/dashboard`}
                className="w-full sm:w-auto h-11 bg-stone-800 text-white px-5 rounded-lg hover:bg-stone-900 transition-colors text-base font-medium"
              >
                {t("go_to_dashboard")}
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className="container mx-auto px-4 max-w-7xl mt-4 sm:mt-8">
              <header className="text-center mb-6 md:mb-8">
                <SectionHeader heading={t("title")} subtitle={t("subtitle")} />
              </header>
            </div>
            
            {eventId ? (
              <EventRegistrationFlow 
                eventId={eventId} 
                onRegistrationComplete={handleRegistrationComplete}
                onCancel={handleCancel}
              />
            ) : (
              <div className="bg-white border border-stone-200 p-4 sm:p-8 rounded-xl shadow-sm text-center">
                <h2 className="text-lg sm:text-xl font-semibold text-stone-900 mb-2 sm:mb-4">{t("no_event_selected")}</h2>
                <p className="text-stone-600 mb-4 sm:mb-6 text-sm sm:text-base">
                  {t("no_event_desc")}
                </p>
                <button
                  onClick={() => window.location.href = `/${locale}/events`}
                  className="h-11 bg-brand_secondary text-white px-6 rounded-lg hover:bg-red-800 transition-colors text-base font-medium"
                >
                  {t("browse_events")}
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
