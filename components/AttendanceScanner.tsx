"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import { Camera, CameraOff, CheckCircle2, AlertCircle, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription } from "@/components/ui/alert";
import type QrScannerType from "qr-scanner";

interface ScanResultSummary {
	member?: {
		fullName?: string;
		email?: string;
		attendeeCount?: number;
		registrationType?: string;
	};
	attendance?: {
		checkInTime?: string;
		attendeeCount?: number;
		attendeeType?: string;
	};
}

interface AttendanceScannerProps {
	eventId: string;
	eventName: string;
	disabled?: boolean;
	onAttendanceMarked?: (result: ScanResultSummary) => void;
}

export default function AttendanceScanner({
	eventId,
	eventName,
	disabled = false,
	onAttendanceMarked,
}: AttendanceScannerProps) {
	const [isScanning, setIsScanning] = useState(false);
	const [lastScanned, setLastScanned] = useState<ScanResultSummary | null>(null);
	const [error, setError] = useState<string>("");
	const [success, setSuccess] = useState<string>("");
	const [processing, setProcessing] = useState(false);

	const videoRef = useRef<HTMLVideoElement>(null);
	const scannerRef = useRef<QrScannerType | null>(null);
	const fileInputRef = useRef<HTMLInputElement>(null);
	const lastQrRef = useRef<{ value: string; timestamp: number }>({ value: "", timestamp: 0 });
	const processingRef = useRef(false);

	const stopCamera = useCallback(() => {
		if (scannerRef.current) {
			scannerRef.current.stop();
			scannerRef.current.destroy();
			scannerRef.current = null;
		}
		setIsScanning(false);
	}, []);

	useEffect(() => {
		return () => {
			stopCamera();
		};
	}, [stopCamera]);

	useEffect(() => {
		// Reset feedback when switching events
		stopCamera();
		setError("");
		setSuccess("");
		setLastScanned(null);
	}, [eventId, stopCamera]);

	const submitQrData = useCallback(
		async (rawQr: string) => {
			const clean = rawQr.trim();
			if (!clean) {
				setError("Empty QR code data.");
				return;
			}

			// Prevent rapid duplicate scans of the exact same QR within 3 seconds
			const now = Date.now();
			if (lastQrRef.current.value === clean && now - lastQrRef.current.timestamp < 3000) {
				return;
			}
			if (processingRef.current) return;

			lastQrRef.current = { value: clean, timestamp: now };
			processingRef.current = true;
			setProcessing(true);
			setError("");
			setSuccess("");

			try {
				const response = await fetch("/api/attendance/checkin", {
					method: "POST",
					headers: { "Content-Type": "application/json" },
					body: JSON.stringify({
						eventId,
						qrData: clean,
						notes: `QR check-in at ${eventName}`,
					}),
				});

				const result = await response.json();

				if (response.ok) {
					const name = result.member?.fullName || result.attendance?.memberName || "Attendee";
					const count = result.attendance?.attendeeCount || 1;
					setSuccess(
						count > 1
							? `Checked in ${name} (${count} attendees)`
							: `Checked in ${name}`
					);
					setLastScanned(result);
					onAttendanceMarked?.(result);
				} else if (response.status === 409) {
					const name = result.member?.fullName || "this attendee";
					const time = result.checkInTime
						? ` at ${new Date(result.checkInTime).toLocaleTimeString()}`
						: "";
					setError(`Attendance already marked for ${name}${time}`);
				} else {
					setError(result.error || "Failed to mark attendance");
				}
			} catch (err) {
				console.error("QR check-in error:", err);
				setError("Network error while checking in QR code.");
			} finally {
				processingRef.current = false;
				setProcessing(false);
			}
		},
		[eventId, eventName, onAttendanceMarked]
	);

	const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
		const file = event.target.files?.[0];
		if (!file) return;

		setError("");
		setSuccess("");

		try {
			const QrScanner = (await import("qr-scanner")).default;
			const qrData = await QrScanner.scanImage(file);
			if (qrData) {
				// Allow immediate re-upload of a file
				lastQrRef.current = { value: "", timestamp: 0 };
				await submitQrData(qrData);
			} else {
				setError("No QR code found in the uploaded image.");
			}
		} catch (err) {
			console.error("Error scanning uploaded QR image:", err);
			setError("Could not read a valid QR code from that image.");
		} finally {
			if (fileInputRef.current) {
				fileInputRef.current.value = "";
			}
		}
	};

	const startCameraScan = async () => {
		if (disabled || isScanning) return;
		setError("");
		setSuccess("");

		try {
			const QrScanner = (await import("qr-scanner")).default;
			setIsScanning(true);

			// Wait a tick for the video element to render visibly
			await new Promise((resolve) => setTimeout(resolve, 50));

			if (!videoRef.current) {
				setIsScanning(false);
				setError("Camera preview could not be initialized.");
				return;
			}

			const qrScanner = new QrScanner(
				videoRef.current,
				(result) => {
					submitQrData(result.data);
				},
				{
					preferredCamera: "environment",
					highlightScanRegion: true,
					highlightCodeOutline: true,
				}
			);

			scannerRef.current = qrScanner;
			await qrScanner.start();
		} catch (err) {
			console.error("Camera scanning error:", err);
			stopCamera();
			setError("Camera access denied or unavailable. You can upload a QR image instead.");
		}
	};

	return (
		<div className="space-y-4">
			{error && (
				<Alert className="border-red-200 bg-red-50">
					<AlertCircle className="h-4 w-4 text-red-600" />
					<AlertDescription className="text-red-800 text-sm">{error}</AlertDescription>
				</Alert>
			)}

			{success && (
				<Alert className="border-emerald-200 bg-emerald-50">
					<CheckCircle2 className="h-4 w-4 text-emerald-700" />
					<AlertDescription className="text-emerald-800 text-sm font-medium">{success}</AlertDescription>
				</Alert>
			)}

			{/* Camera Viewfinder */}
			{isScanning && (
				<div className="relative rounded-xl overflow-hidden border border-stone-200 bg-stone-950">
					<video ref={videoRef} className="w-full max-h-72 object-cover" muted playsInline />
					<div className="p-2.5 bg-stone-900/90 text-stone-100 text-sm flex items-center justify-between">
						<span>{processing ? "Verifying QR pass..." : "Point camera at Event QR Pass or Member ID Card"}</span>
						<Button
							type="button"
							size="sm"
							variant="outline"
							onClick={stopCamera}
							className="h-8 bg-white text-stone-900 border-stone-200 hover:bg-stone-100"
						>
							<CameraOff className="w-3.5 h-3.5 mr-1.5" />
							Stop
						</Button>
					</div>
				</div>
			)}

			<div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
				{!isScanning ? (
					<Button
						type="button"
						onClick={startCameraScan}
						disabled={disabled}
						className="h-11 bg-brand_secondary hover:bg-red-800 text-white text-base font-medium gap-2"
					>
						<Camera className="w-4 h-4" />
						Scan with Camera
					</Button>
				) : (
					<Button
						type="button"
						onClick={stopCamera}
						variant="outline"
						className="h-11 border-stone-300 text-stone-900 text-base font-medium gap-2"
					>
						<CameraOff className="w-4 h-4" />
						Stop Camera
					</Button>
				)}

				<Button
					type="button"
					onClick={() => fileInputRef.current?.click()}
					disabled={disabled || processing}
					variant="outline"
					className="h-11 border-stone-200 text-stone-800 hover:bg-stone-100 text-base font-medium gap-2"
				>
					<Upload className="w-4 h-4" />
					Upload QR Image
				</Button>
			</div>

			<input
				ref={fileInputRef}
				type="file"
				accept="image/*"
				onChange={handleFileUpload}
				className="hidden"
			/>

			{lastScanned?.member?.fullName && (
				<div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-sm text-emerald-900 flex items-center justify-between gap-3">
					<div>
						<span className="font-semibold">{lastScanned.member.fullName}</span>
						{lastScanned.attendance?.attendeeCount && lastScanned.attendance.attendeeCount > 1 && (
							<span className="ml-2 text-emerald-700 tabular-nums">
								· {lastScanned.attendance.attendeeCount} attendees
							</span>
						)}
					</div>
					{lastScanned.attendance?.checkInTime && (
						<span className="text-emerald-700 tabular-nums">
							{new Date(lastScanned.attendance.checkInTime).toLocaleTimeString()}
						</span>
					)}
				</div>
			)}
		</div>
	);
}
