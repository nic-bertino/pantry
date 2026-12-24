import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import Script from "next/script";
import "./globals.css";

const geist = Geist({
	subsets: ["latin"],
	variable: "--font-sans",
});

const geistMono = Geist_Mono({
	variable: "--font-geist-mono",
	subsets: ["latin"],
});

export const viewport: Viewport = {
	width: "device-width",
	initialScale: 1,
	viewportFit: "cover",
	themeColor: [
		{ media: "(prefers-color-scheme: light)", color: "#2f6b53" },
		{ media: "(prefers-color-scheme: dark)", color: "#16221d" },
	],
};

export const metadata: Metadata = {
	title: "Find Food Now",
	description: "Free food distribution finder for San Diego",
	icons: {
		icon: [
			{ url: "/favicon.svg", type: "image/svg+xml" },
			{ url: "/favicon-96x96.png", type: "image/png", sizes: "96x96" },
		],
		apple: "/apple-touch-icon.png",
	},
	manifest: "/manifest.webmanifest",
	openGraph: {
		title: "Find Food Now",
		description: "Free food distribution finder for San Diego",
		type: "website",
		images: [{ url: "/web-app-manifest-512x512.png", width: 512, height: 512 }],
	},
	twitter: {
		card: "summary",
		title: "Find Food Now",
		description: "Free food distribution finder for San Diego",
		images: ["/web-app-manifest-512x512.png"],
	},
};

export default function RootLayout({
	children,
}: Readonly<{
	children: React.ReactNode;
}>) {
	return (
		<html lang="en" className={geist.variable}>
			<body className={`${geistMono.variable} antialiased`}>
				{children}

				{process.env.NEXT_PUBLIC_CLARITY_PROJECT_ID && (
					<Script
						id="clarity-script"
						strategy="afterInteractive"
						dangerouslySetInnerHTML={{
							__html: `
							(function(c,l,a,r,i,t,y){
								c[a]=c[a]||function(){(c[a].q=c[a].q||[]).push(arguments)};
								t=l.createElement(r);t.async=1;t.src="https://www.clarity.ms/tag/"+i;
								y=l.getElementsByTagName(r)[0];y.parentNode.insertBefore(t,y);
							})(window, document, "clarity", "script", "${process.env.NEXT_PUBLIC_CLARITY_PROJECT_ID}");
						`,
						}}
					/>
				)}
			</body>
		</html>
	);
}
