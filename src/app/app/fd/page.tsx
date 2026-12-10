"use client";

export default function FakeDashPage() {
  return (
    <div className="h-[calc(100vh-3.5rem)] overflow-hidden md:h-screen">
      <iframe title="FakeDash" src="https://retours.keodashboard.com/dashboard" allowFullScreen className="fd-frame" />
    </div>
  );
}
