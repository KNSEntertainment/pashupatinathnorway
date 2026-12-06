"use client";
import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
	AlertDialog,
	AlertDialogAction,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
	AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Upload, Download, CheckCircle, XCircle, AlertCircle, AlertTriangle } from "lucide-react";

interface UploadResult {
	success: number;
	failed: number;
	skipped: number;
	errors: string[];
	processedMembers: Array<{
		firstName: string;
		lastName: string;
		email: string;
	}>;
}

function isCsvFile(file?: File | null): file is File {
	if (!file) return false;
	return (
		file.type === "text/csv" ||
		file.type === "application/vnd.ms-excel" ||
		file.name.toLowerCase().endsWith(".csv")
	);
}

export default function BulkMembershipUpload() {
	const [file, setFile] = useState<File | null>(null);
	const [uploading, setUploading] = useState(false);
	const [result, setResult] = useState<UploadResult | null>(null);
	const [error, setError] = useState<string | null>(null);

	const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
		const selectedFile = e.target.files?.[0];
		if (isCsvFile(selectedFile)) {
			setFile(selectedFile);
			setError(null);
			setResult(null);
		} else {
			setError("Please select a CSV file");
			setFile(null);
		}
	};

	const handleDownloadTemplate = async () => {
		try {
			const response = await fetch("/api/membership/template");
			if (!response.ok) {
				throw new Error("Failed to download template");
			}

			const blob = await response.blob();
			const url = window.URL.createObjectURL(blob);
			const a = document.createElement("a");
			a.href = url;
			a.download = "membership-template.csv";
			document.body.appendChild(a);
			a.click();
			window.URL.revokeObjectURL(url);
			document.body.removeChild(a);
		} catch {
			setError("Failed to download template");
		}
	};

	const handleUpload = async () => {
		if (!file) {
			setError("Please select a file first");
			return;
		}

		setUploading(true);
		setError(null);
		setResult(null);

		try {
			const formData = new FormData();
			formData.append("file", file);

			const response = await fetch("/api/membership/bulk-upload", {
				method: "POST",
				body: formData,
			});

			const data = await response.json();

			if (!response.ok) {
				throw new Error(data.error || "Upload failed");
			}

			setResult(data.results);
		} catch (err) {
			setError(err instanceof Error ? err.message : "Upload failed");
		} finally {
			setUploading(false);
		}
	};

	return (
		<div className="max-w-3xl mx-auto">
			<Card>
				<CardHeader>
					<CardTitle className="flex items-center gap-2 text-lg font-semibold">
						<Upload className="h-5 w-5" />
						Bulk Membership CSV Import
					</CardTitle>
				</CardHeader>
				<CardContent className="space-y-4">
					<div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border rounded-lg p-4 bg-gray-50">
						<span className="text-sm font-medium text-gray-700">CSV Template</span>
						<Button onClick={handleDownloadTemplate} variant="outline" size="sm" className="flex items-center gap-2">
							<Download className="h-4 w-4" />
							Download Template
						</Button>
					</div>

					<div className="border rounded-lg p-4 bg-gray-50 space-y-2">
						<label className="block text-sm font-medium text-gray-700">Select CSV File</label>
						<input
							type="file"
							accept=".csv"
							onChange={handleFileChange}
							className="block w-full text-sm text-gray-600 file:mr-4 file:py-2 file:px-4 file:rounded-md file:border file:border-gray-300 file:text-sm file:font-medium file:bg-white file:text-gray-700 hover:file:bg-gray-100"
						/>
						{file && <div className="text-xs text-gray-600">Selected: {file.name}</div>}
					</div>

					<AlertDialog>
						<AlertDialogTrigger asChild>
							<Button disabled={!file || uploading} className="w-full">
								{uploading ? "Uploading..." : "Upload Memberships"}
							</Button>
						</AlertDialogTrigger>
						<AlertDialogContent>
							<AlertDialogHeader>
								<AlertDialogTitle className="flex items-center gap-2">
									<AlertTriangle className="w-5 h-5 text-amber-600" />
									Confirm Bulk Upload
								</AlertDialogTitle>
								<AlertDialogDescription>
									Import memberships from <strong>{file?.name}</strong> ({file ? (file.size / 1024).toFixed(1) : 0} KB). This action is logged.
								</AlertDialogDescription>
							</AlertDialogHeader>
							<AlertDialogFooter>
								<AlertDialogCancel>Cancel</AlertDialogCancel>
								<AlertDialogAction onClick={handleUpload}>Upload</AlertDialogAction>
							</AlertDialogFooter>
						</AlertDialogContent>
					</AlertDialog>

					{error && (
						<Alert variant="destructive">
							<AlertCircle className="h-4 w-4" />
							<AlertDescription>{error}</AlertDescription>
						</Alert>
					)}

					{result && (
						<div className="space-y-3">
							<Alert>
								<CheckCircle className="h-4 w-4" />
								<AlertDescription>
									Added: {result.success}, Failed: {result.failed}
									{result.skipped > 0 && `, Skipped (duplicates): ${result.skipped}`}
								</AlertDescription>
							</Alert>

							{result.processedMembers.length > 0 && (
								<div className="border rounded-lg p-3 bg-gray-50">
									<h4 className="text-sm font-medium text-gray-800 mb-2">
										Added Members ({result.processedMembers.length})
									</h4>
									<div className="space-y-1 max-h-40 overflow-y-auto text-sm text-gray-700">
										{result.processedMembers.map((member, index) => (
											<div key={index}>
												{member.firstName} {member.lastName} — {member.email}
											</div>
										))}
									</div>
								</div>
							)}

							{result.errors.length > 0 && (
								<div className="border rounded-lg p-3 bg-red-50">
									<h4 className="text-sm font-medium text-red-800 mb-2 flex items-center gap-2">
										<XCircle className="h-4 w-4" />
										Errors ({result.errors.length})
									</h4>
									<div className="space-y-1 max-h-40 overflow-y-auto text-sm text-red-700">
										{result.errors.map((errMsg, index) => (
											<div key={index}>{errMsg}</div>
										))}
									</div>
								</div>
							)}
						</div>
					)}
				</CardContent>
			</Card>
		</div>
	);
}
