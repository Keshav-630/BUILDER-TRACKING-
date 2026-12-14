"use client";

export function PrintButton() {
  return (
    <button onClick={() => window.print()} className="btn-dark btn-sm">
      Print / Save PDF
    </button>
  );
}
