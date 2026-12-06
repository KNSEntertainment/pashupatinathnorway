"use client";

interface UniversalLoaderProps {
  size?: "sm" | "md" | "lg" | "xl";
  variant?: "spinner" | "pulse" | "dots";
  showLogo?: boolean;
  text?: string;
  className?: string;
}

export default function UniversalLoader({
  size = "md",
  variant = "spinner",
  showLogo = true,
  text,
  className = "",
}: UniversalLoaderProps) {
  const sizeConfig = {
    sm: {
      width: 120,
      height: 112,
      inlineSpinner: "w-5 h-5",
      dots: "gap-1",
      text: "text-xs",
    },
    md: {
      width: 240,
      height: 224,
      inlineSpinner: "w-6 h-6",
      dots: "gap-2",
      text: "text-sm",
    },
    lg: {
      width: 240,
      height: 224,
      inlineSpinner: "w-8 h-8",
      dots: "gap-2",
      text: "text-base",
    },
    xl: {
      width: 280,
      height: 261,
      inlineSpinner: "w-10 h-10",
      dots: "gap-3",
      text: "text-lg",
    },
  };

  const config = sizeConfig[size];

  const renderLoader = () => {
    if (!showLogo) {
      if (variant === "dots") {
        return (
          <div className={`flex ${config.dots}`}>
            {[0, 1, 2].map((i) => (
              <div
                key={i}
                className="w-2 h-2 bg-brand_primary rounded-full animate-pulse"
                style={{
                  animationDelay: `${i * 0.2}s`,
                  animationDuration: "1s",
                }}
              />
            ))}
          </div>
        );
      }

      return (
        <div
          className={`${config.inlineSpinner} rounded-full border-2 border-brand_primary border-t-transparent animate-spin`}
        />
      );
    }

    return (
      /* eslint-disable-next-line @next/next/no-img-element */
      <img
        src="/temple-loader.svg"
        alt="Loading"
        width={config.width}
        height={config.height}
        className="object-contain"
      />
    );
  };

  return (
    <div className={`flex flex-col items-center justify-center gap-3 ${className}`}>
      {renderLoader()}
      {text && (
        <p className={`${config.text} text-gray-600 font-medium`}>
          {text}
        </p>
      )}
    </div>
  );
}
