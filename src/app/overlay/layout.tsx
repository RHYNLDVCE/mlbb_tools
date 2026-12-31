import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "MLBB Broadcast Overlay",
  description: "OBS transparent 1920x1080 broadcast overlay",
};

export default function OverlayLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <>
      <style>{`
        html, body {
          background: transparent !important;
          background-color: transparent !important;
          overflow: hidden !important;
          margin: 0 !important;
          padding: 0 !important;
          width: 100% !important;
          height: 100% !important;
        }
      `}</style>
      <div className="fixed inset-0 w-screen h-screen overflow-hidden bg-transparent select-none">
        {children}
      </div>
    </>
  );
}
