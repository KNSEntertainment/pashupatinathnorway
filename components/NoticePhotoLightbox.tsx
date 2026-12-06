"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { X, ZoomIn, ZoomOut, ChevronLeft, ChevronRight, Download, Calendar } from "lucide-react";

export interface LightboxImage {
	src: string;
	title: string;
	date?: string;
}

interface NoticePhotoLightboxProps {
	isOpen: boolean;
	onClose: () => void;
	images: LightboxImage[];
	initialIndex?: number;
	labels?: {
		close?: string;
		zoomIn?: string;
		zoomOut?: string;
		download?: string;
	};
}

export default function NoticePhotoLightbox({ isOpen, onClose, images, initialIndex = 0, labels }: NoticePhotoLightboxProps) {
	const [mounted, setMounted] = useState(false);
	const [currentIndex, setCurrentIndex] = useState(initialIndex);
	const [zoomed, setZoomed] = useState(false);

	useEffect(() => {
		setMounted(true);
	}, []);

	useEffect(() => {
		if (isOpen) {
			setCurrentIndex(initialIndex);
			setZoomed(false);
		}
	}, [isOpen, initialIndex]);

	useEffect(() => {
		if (!isOpen) return;

		const previousOverflow = document.body.style.overflow;
		document.body.style.overflow = "hidden";

		const handleKeyDown = (e: KeyboardEvent) => {
			if (e.key === "Escape") {
				onClose();
			} else if (e.key === "ArrowLeft" && images.length > 1) {
				setZoomed(false);
				setCurrentIndex((prev) => (prev === 0 ? images.length - 1 : prev - 1));
			} else if (e.key === "ArrowRight" && images.length > 1) {
				setZoomed(false);
				setCurrentIndex((prev) => (prev === images.length - 1 ? 0 : prev + 1));
			}
		};

		window.addEventListener("keydown", handleKeyDown);
		return () => {
			document.body.style.overflow = previousOverflow;
			window.removeEventListener("keydown", handleKeyDown);
		};
	}, [isOpen, images.length, onClose]);

	if (!mounted || !isOpen || images.length === 0) return null;

	const currentImage = images[currentIndex] ?? images[0];
	const hasMultiple = images.length > 1;

	const goPrev = (e: React.MouseEvent) => {
		e.stopPropagation();
		setZoomed(false);
		setCurrentIndex((prev) => (prev === 0 ? images.length - 1 : prev - 1));
	};

	const goNext = (e: React.MouseEvent) => {
		e.stopPropagation();
		setZoomed(false);
		setCurrentIndex((prev) => (prev === images.length - 1 ? 0 : prev + 1));
	};

	return createPortal(
		<div
			className="fixed inset-0 z-[100] bg-black/95 backdrop-blur-md flex flex-col animate-fadeIn"
			role="dialog"
			aria-modal="true"
			aria-label={currentImage.title}
			onClick={onClose}
		>
			{/* Top Toolbar */}
			<div
				className="flex items-center justify-between gap-4 px-4 sm:px-6 py-4 bg-gradient-to-b from-black/80 to-transparent text-white z-20"
				onClick={(e) => e.stopPropagation()}
			>
				<div className="min-w-0 flex-1">
					<h3 className="text-sm sm:text-base font-semibold text-white truncate">{currentImage.title}</h3>
					<div className="flex items-center gap-3 text-xs text-white/70 mt-0.5">
						{currentImage.date && (
							<span className="inline-flex items-center gap-1">
								<Calendar className="w-3.5 h-3.5 text-brand_primary" />
								{currentImage.date}
							</span>
						)}
						{hasMultiple && (
							<span>
								{currentIndex + 1} / {images.length}
							</span>
						)}
					</div>
				</div>

				<div className="flex items-center gap-2 flex-shrink-0">
					<button
						type="button"
						onClick={() => setZoomed((z) => !z)}
						className="inline-flex items-center gap-1.5 px-3 py-2 rounded-full bg-white/10 hover:bg-white/20 text-white text-xs sm:text-sm font-medium transition-colors"
						title={zoomed ? labels?.zoomOut || "Zoom out" : labels?.zoomIn || "Zoom in"}
						aria-label={zoomed ? labels?.zoomOut || "Zoom out" : labels?.zoomIn || "Zoom in"}
					>
						{zoomed ? <ZoomOut className="w-4 h-4" /> : <ZoomIn className="w-4 h-4" />}
						<span className="hidden sm:inline">{zoomed ? labels?.zoomOut || "Fit" : labels?.zoomIn || "Zoom"}</span>
					</button>

					<a
						href={currentImage.src}
						target="_blank"
						rel="noopener noreferrer"
						download
						className="inline-flex items-center gap-1.5 px-3 py-2 rounded-full bg-white/10 hover:bg-white/20 text-white text-xs sm:text-sm font-medium transition-colors"
						title={labels?.download || "Download photo"}
						aria-label={labels?.download || "Download photo"}
					>
						<Download className="w-4 h-4" />
						<span className="hidden sm:inline">{labels?.download || "Save"}</span>
					</a>

					<button
						type="button"
						onClick={onClose}
						className="w-10 h-10 rounded-full bg-white/15 hover:bg-brand_secondary text-white flex items-center justify-center transition-colors"
						title={labels?.close || "Close"}
						aria-label={labels?.close || "Close"}
					>
						<X className="w-5 h-5" />
					</button>
				</div>
			</div>

			{/* Main Full-Page Photo Area */}
			<div className={`relative flex-1 w-full flex items-center justify-center p-3 sm:p-8 ${zoomed ? "overflow-auto" : "overflow-hidden"}`}>
				{hasMultiple && (
					<button
						type="button"
						onClick={goPrev}
						className="fixed left-3 sm:left-6 top-1/2 -translate-y-1/2 z-20 w-11 h-11 sm:w-12 sm:h-12 rounded-full bg-black/50 hover:bg-white/20 border border-white/20 text-white flex items-center justify-center transition-all"
						aria-label="Previous photo"
					>
						<ChevronLeft className="w-6 h-6" />
					</button>
				)}

				<div
					onClick={(e) => {
						e.stopPropagation();
						setZoomed((z) => !z);
					}}
					className={`relative flex items-center justify-center transition-transform duration-300 ${zoomed ? "cursor-zoom-out scale-150 sm:scale-[1.75] my-auto" : "cursor-zoom-in w-full h-full"}`}
				>
					{/* eslint-disable-next-line @next/next/no-img-element */}
					<img
						src={currentImage.src}
						alt={currentImage.title}
						className="max-w-full max-h-[82vh] w-auto h-auto object-contain rounded-lg shadow-2xl select-none"
					/>
				</div>

				{hasMultiple && (
					<button
						type="button"
						onClick={goNext}
						className="fixed right-3 sm:right-6 top-1/2 -translate-y-1/2 z-20 w-11 h-11 sm:w-12 sm:h-12 rounded-full bg-black/50 hover:bg-white/20 border border-white/20 text-white flex items-center justify-center transition-all"
						aria-label="Next photo"
					>
						<ChevronRight className="w-6 h-6" />
					</button>
				)}
			</div>
		</div>,
		document.body,
	);
}
