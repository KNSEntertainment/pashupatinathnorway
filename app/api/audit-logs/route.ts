import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/app/api/auth/[...nextauth]/options";
import { canAccessAttendance, hasAdminAccess } from "@/lib/roles";
import { requireMembershipAdmin } from "@/lib/apiAuth";
import connectDB from "@/lib/mongodb";
import AuditLog from "@/models/AuditLog.Model";

const PROTECTED_EXPORT_AUDIT_ACTIONS = new Set([
  "download_members_csv",
  "download_members_excel",
  "export_flagged_members",
  "download_voters_list_pdf",
  "membership_export_otp_requested",
  "membership_export_otp_failed",
]);

export async function GET(request: Request) {
  try {
    const auth = await requireMembershipAdmin();
    if (auth.response) return auth.response;

    await connectDB();

    // Parse query parameters for filtering and pagination
    const { searchParams } = new URL(request.url);
    const page = parseInt(searchParams.get('page') || '1');
    const limit = parseInt(searchParams.get('limit') || '20');
    const action = searchParams.get('action');
    const status = searchParams.get('status');
    const startDate = searchParams.get('startDate');
    const endDate = searchParams.get('endDate');

    // Build filter query
    const filter: {
      action?: string;
      status?: string;
      timestamp?: {
        $gte?: Date;
        $lte?: Date;
      };
    } = {};
    
    if (action) {
      filter.action = action;
    }
    
    if (status) {
      filter.status = status;
    }
    
    if (startDate || endDate) {
      filter.timestamp = {};
      if (startDate) {
        // Set the start date to the beginning of the day (00:00:00)
        const startDateTime = new Date(startDate);
        startDateTime.setHours(0, 0, 0, 0);
        filter.timestamp.$gte = startDateTime;
      }
      if (endDate) {
        // Set the end date to the end of the day (23:59:59)
        const endDateTime = new Date(endDate);
        endDateTime.setHours(23, 59, 59, 999);
        filter.timestamp.$lte = endDateTime;
      }
    }

    // Calculate skip for pagination
    const skip = (page - 1) * limit;

    // Fetch audit logs with pagination
    const [auditLogs, totalCount] = await Promise.all([
      AuditLog.find(filter)
        .sort({ timestamp: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      AuditLog.countDocuments(filter)
    ]);

    // Format the response
    const formattedLogs = auditLogs.map(log => ({
      id: log._id,
      action: log.action,
      user: log.user,
      details: log.details,
      ipAddress: log.ipAddress,
      userAgent: log.userAgent,
      timestamp: log.timestamp,
      status: log.status,
      errorMessage: log.errorMessage,
      createdAt: log.createdAt,
      updatedAt: log.updatedAt
    }));

    return NextResponse.json({
      logs: formattedLogs,
      total: totalCount,
      page,
      limit,
      pages: Math.ceil(totalCount / limit)
    });

  } catch (error) {
    console.error("Error fetching audit logs:", error);
    return NextResponse.json(
      { 
        success: false, 
        error: "Failed to fetch audit logs",
        details: error instanceof Error ? error.message : "Unknown error"
      },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    await connectDB();

    const session = await getServerSession(authOptions);
    if (!session?.user) {
      return NextResponse.json(
        { success: false, error: "Unauthorized. Admin access required." },
        { status: 401 }
      );
    }

    const { action, details } = await request.json();

    if (PROTECTED_EXPORT_AUDIT_ACTIONS.has(action)) {
      return NextResponse.json(
        { success: false, error: "Export audit logs are managed strictly by the server." },
        { status: 403 }
      );
    }

    if (!hasAdminAccess(session.user.role) && !(action === "export_attendance" && canAccessAttendance(session.user.role))) {
      return NextResponse.json(
        { success: false, error: "Unauthorized. Admin access required." },
        { status: 403 }
      );
    }

    if (!action) {
      return NextResponse.json(
        { success: false, error: "Action is required" },
        { status: 400 }
      );
    }

    // Get client information
    const userAgent = request.headers.get('user-agent') || 'Unknown';
    const ipAddress = request.headers.get('x-forwarded-for') || 
                     request.headers.get('x-real-ip') || 
                     'Unknown';

    // Create audit log entry
    const auditLog = new AuditLog({
      action,
      user: {
        id: session.user.id,
        name: session.user.fullName || session.user.name,
        email: session.user.email,
        role: session.user.role
      },
      details: details || {},
      ipAddress,
      userAgent,
      status: 'initiated'
    });

    await auditLog.save();

    return NextResponse.json({
      success: true,
      data: auditLog
    });

  } catch (error) {
    console.error("Error creating audit log:", error);
    return NextResponse.json(
      { 
        success: false, 
        error: "Failed to create audit log",
        details: error instanceof Error ? error.message : "Unknown error"
      },
      { status: 500 }
    );
  }
}

export async function PUT(request: Request) {
  try {
    await connectDB();

    const session = await getServerSession(authOptions);
    if (!session?.user) {
      return NextResponse.json(
        { success: false, error: "Unauthorized. Admin access required." },
        { status: 401 }
      );
    }

    const { action, status, errorMessage, details } = await request.json();

    if (PROTECTED_EXPORT_AUDIT_ACTIONS.has(action)) {
      return NextResponse.json(
        { success: false, error: "Export audit logs are immutable and cannot be modified." },
        { status: 403 }
      );
    }

    if (!hasAdminAccess(session.user.role) && !(action === "export_attendance" && canAccessAttendance(session.user.role))) {
      return NextResponse.json(
        { success: false, error: "Unauthorized. Admin access required." },
        { status: 403 }
      );
    }

    if (!action || !status) {
      return NextResponse.json(
        { success: false, error: "Action and status are required" },
        { status: 400 }
      );
    }

    // Find the most recent audit log for this action by this user
    const auditLog = await AuditLog.findOne({
      action,
      'user.id': session.user.id
    }).sort({ timestamp: -1 });

    if (!auditLog) {
      return NextResponse.json(
        { success: false, error: "No audit log found for this action" },
        { status: 404 }
      );
    }

    // Update the audit log
    const updateData: {
      status: string;
      updatedAt: Date;
      errorMessage?: string;
      details?: object;
    } = {
      status,
      updatedAt: new Date()
    };

    if (errorMessage) {
      updateData.errorMessage = errorMessage;
    }

    if (details) {
      updateData.details = { ...auditLog.details, ...details };
    }

    await AuditLog.findByIdAndUpdate(auditLog._id, updateData);

    return NextResponse.json({
      success: true,
      message: "Audit log updated successfully"
    });

  } catch (error) {
    console.error("Error updating audit log:", error);
    return NextResponse.json(
      { 
        success: false, 
        error: "Failed to update audit log",
        details: error instanceof Error ? error.message : "Unknown error"
      },
      { status: 500 }
    );
  }
}
