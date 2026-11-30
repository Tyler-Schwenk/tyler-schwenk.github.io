"use client";

export interface StatCardProps {
  label: string;
  value: string;
  icon: string;
  small?: boolean;
}

/**
 * Retro-styled stat card component.
 *
 * @param props - Stat card props.
 * @returns Stat card component.
 */
export function StatCard({ label, value, icon, small = false }: StatCardProps) {
  return (
    <div className="bg-[#1a1a1a] border-2 border-[#E3B800] rounded-lg p-4 text-center hover:shadow-[0_0_15px_rgba(227,184,0,0.4)] transition-shadow">
      <div className="text-3xl mb-2">{icon}</div>
      <div className="text-gray-400 text-xs uppercase tracking-wider mb-1 font-mono">
        {label}
      </div>
      <div
        className={`text-[#E3B800] font-bold font-mono ${small ? "text-sm" : "text-2xl"}`}
      >
        {value}
      </div>
    </div>
  );
}
