"use client";

import type { CSSProperties } from "react";
import PageWrapper from "@/components/PageWrapper";

const STRIPE_PX = 44;
const SCALLOP_PX = STRIPE_PX / 2;

// striped cloth, cut so every stripe ends in its own round scallop
const AWNING_MASK = `linear-gradient(#000 0 0) top / 100% calc(100% - ${SCALLOP_PX - 1}px) no-repeat, radial-gradient(circle at 50% 0, #000 ${SCALLOP_PX - 0.5}px, transparent ${SCALLOP_PX}px) bottom left / ${STRIPE_PX}px ${SCALLOP_PX}px repeat-x`;
const AWNING_STYLE: CSSProperties = {
  backgroundImage: `linear-gradient(rgba(0,0,0,0.16), transparent 45%), repeating-linear-gradient(90deg, #2f5d48 0 ${STRIPE_PX}px, #fffaf0 ${STRIPE_PX}px ${STRIPE_PX * 2}px)`,
  mask: AWNING_MASK,
  WebkitMask: AWNING_MASK,
};

const HEADING_CLASS = "font-[family-name:var(--font-cafe-display)] leading-[1.05] text-balance";
const TEXT_CLASS = "mx-auto max-w-[56ch] text-[17px] leading-[1.65] text-pretty md:text-lg md:leading-[1.65]";
const BUTTON_CLASS =
  "inline-block rounded-full px-6 py-3 text-base font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4";

/** coffee shop ratings, dressed up like the front of a coffee shop */
export default function SDWorkspaces() {
  return (
    <PageWrapper>
      <div className="min-h-screen bg-[#f0dfc4] text-center text-[#3d2619] font-[family-name:var(--font-kitchen-sans)]">
        <div aria-hidden className="drop-shadow-[0_5px_5px_rgba(61,38,25,0.28)]">
          <div className="h-24 md:h-28" style={AWNING_STYLE} />
        </div>

        <div className="mx-auto max-w-6xl px-4 pt-8 pb-14 md:px-6 md:pt-12 md:pb-20">
          <CoffeeCup />
          <h1 className={`mt-4 text-[clamp(2rem,10.6vw,2.6rem)] md:text-7xl ${HEADING_CLASS}`}>SD WORKSPACES</h1>
          <p className={`mt-5 ${TEXT_CLASS}`}>
            Tava and I have been on a mission to find the best workspaces in San Diego.
            We rate coffee shops, cafes, and other venues based on their workability -
            including wifi, seating, ambiance, and of course, the coffee quality.
          </p>
          <a
            href="https://docs.google.com/spreadsheets/d/e/2PACX-1vQb8v471W90j8OrmKpMlij5kMDcZBvbOMaYNJnM_8RwnGw4LGEIAy4gl1aFUk6B8ZSavJ83Nw_-dnDz/pubhtml"
            target="_blank"
            rel="noopener noreferrer"
            className={`mt-7 bg-[#2f5d48] text-[#fffaf0] hover:bg-[#234737] focus-visible:outline-[#2f5d48] ${BUTTON_CLASS}`}
          >
            Open Full Spreadsheet in Google Sheets
          </a>

          {/* phones get the sheet zoomed out so more than one column fits next to the frozen names */}
          <div className="mt-10 h-[70vh] overflow-hidden rounded-2xl border-[6px] border-[#6b432b] bg-white shadow-[0_14px_30px_-10px_rgba(61,38,25,0.45)] md:h-[calc(100vh-200px)] md:min-h-[600px] md:border-[10px]">
            <iframe
              src="https://docs.google.com/spreadsheets/d/e/2PACX-1vQb8v471W90j8OrmKpMlij5kMDcZBvbOMaYNJnM_8RwnGw4LGEIAy4gl1aFUk6B8ZSavJ83Nw_-dnDz/pubhtml?gid=0&amp;single=true&amp;widget=true&amp;headers=false"
              className="h-[calc(100%/0.7)] w-[calc(100%/0.7)] max-w-none origin-top-left scale-[0.7] border-0 md:h-full md:w-full md:scale-100"
              title="SD Workspaces Rating System"
            />
          </div>
        </div>

        <div className="border-t-[10px] border-[#6b432b] bg-[#2f5d48] px-4 py-14 text-[#fffaf0] md:py-20">
          <h2 className={`text-[2rem] md:text-5xl ${HEADING_CLASS}`}>BOZEMAN WORKSPACES</h2>
          <p className={`mt-4 ${TEXT_CLASS}`}>New sheet made by Tava since he moved to Bozeman :(</p>
          <a
            href="https://docs.google.com/spreadsheets/d/1O4NNZY3f4KaZtZf8Irwbr3dvEzESs9g3nltQSwEez6I/edit?gid=0#gid=0"
            target="_blank"
            rel="noopener noreferrer"
            className={`mt-7 bg-[#fffaf0] text-[#3d2619] hover:bg-[#f0dfc4] focus-visible:outline-[#fffaf0] ${BUTTON_CLASS}`}
          >
            Open Bozeman Spreadsheet in Google Sheets
          </a>
        </div>
      </div>
    </PageWrapper>
  );
}

function CoffeeCup() {
  return (
    <svg aria-hidden viewBox="0 0 120 104" className="mx-auto h-24 w-auto md:h-28">
      <g fill="none" stroke="#b98d63" strokeWidth="4" strokeLinecap="round">
        <path d="M42 30c-5-6 5-10 0-18" />
        <path d="M56 28c-5-7 5-12 0-22" />
        <path d="M70 30c-5-6 5-10 0-18" />
      </g>
      <path d="M86 50h6a12 12 0 0 1 0 24h-10" fill="none" stroke="#fffaf0" strokeWidth="7" />
      <path d="M24 40h64v20a30 30 0 0 1-30 30h-4a30 30 0 0 1-30-30z" fill="#fffaf0" />
      <path d="M24.5 56h63v6h-63z" fill="#2f5d48" />
      <ellipse cx="56" cy="40" rx="32" ry="6" fill="#fffaf0" />
      <ellipse cx="56" cy="40.5" rx="27" ry="4" fill="#6b432b" />
      <rect x="12" y="91" width="88" height="7" rx="3.5" fill="#6b432b" />
    </svg>
  );
}
