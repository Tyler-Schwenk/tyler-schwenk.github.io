"use client";

import PageWrapper from "@/components/PageWrapper";

const HEADING_CLASS =
  "font-medium text-[var(--k-white)] text-center font-[family-name:var(--k-font-serif)] drop-shadow-[2px_2px_0_rgba(56,28,0,0.35)]";
const CARD_CLASS =
  "rounded-[3px] border border-[var(--k-border-default)] bg-[var(--k-neutral-primary-soft)] p-4 md:p-6 shadow-[var(--k-shadow-window)]";
const TEXT_CLASS = "mb-5 text-[15px] leading-relaxed text-[var(--k-body)]";
const BUTTON_CLASS =
  "inline-flex items-center justify-center rounded-[3px] border border-[var(--k-border-default-strong)] bg-[var(--k-button-secondary)] px-[18px] py-[9px] text-sm font-medium text-[var(--k-white)] transition-colors duration-[120ms] hover:bg-[var(--k-brand-strong)] active:translate-y-px focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--k-border-brand)]";

/** coffee shop ratings, styled with the kitchen's theme (website/docs/KITCHEN.md) */
export default function SDWorkspaces() {
  return (
    <PageWrapper>
      <div
        className="kitchen-theme min-h-screen bg-cover bg-center bg-fixed pt-20 pb-12 md:py-16 font-[family-name:var(--k-font-sans)]"
        style={{ backgroundImage: "url('/images/woodbackground.jpg')" }}
      >
        <div className="container mx-auto px-4 md:px-6 max-w-6xl">
          <h1 className={`mb-6 text-3xl md:text-4xl ${HEADING_CLASS}`}>SD WORKSPACES</h1>

          <div className={CARD_CLASS}>
            <p className={TEXT_CLASS}>
              Tava and I have been on a mission to find the best workspaces in San Diego.
              We rate coffee shops, cafes, and other venues based on their workability -
              including wifi, seating, ambiance, and of course, the coffee quality.
            </p>
            <a
              href="https://docs.google.com/spreadsheets/d/e/2PACX-1vQb8v471W90j8OrmKpMlij5kMDcZBvbOMaYNJnM_8RwnGw4LGEIAy4gl1aFUk6B8ZSavJ83Nw_-dnDz/pubhtml"
              target="_blank"
              rel="noopener noreferrer"
              className={BUTTON_CLASS}
            >
              Open Full Spreadsheet in Google Sheets
            </a>

            {/* phones get the sheet zoomed out so more than one column fits next to the frozen names */}
            <div className="mt-5 h-[70vh] overflow-hidden rounded-[3px] border border-[var(--k-border-default)] bg-white md:h-[calc(100vh-350px)] md:min-h-[600px]">
              <iframe
                src="https://docs.google.com/spreadsheets/d/e/2PACX-1vQb8v471W90j8OrmKpMlij5kMDcZBvbOMaYNJnM_8RwnGw4LGEIAy4gl1aFUk6B8ZSavJ83Nw_-dnDz/pubhtml?gid=0&amp;single=true&amp;widget=true&amp;headers=false"
                className="h-[calc(100%/0.7)] w-[calc(100%/0.7)] max-w-none origin-top-left scale-[0.7] border-0 md:h-full md:w-full md:scale-100"
                title="SD Workspaces Rating System"
              />
            </div>
          </div>

          <h2 className={`mt-12 mb-6 text-2xl md:text-3xl ${HEADING_CLASS}`}>BOZEMAN WORKSPACES</h2>

          <div className={CARD_CLASS}>
            <p className={TEXT_CLASS}>New sheet made by Tava since he moved to Bozeman :(</p>
            <a
              href="https://docs.google.com/spreadsheets/d/1O4NNZY3f4KaZtZf8Irwbr3dvEzESs9g3nltQSwEez6I/edit?gid=0#gid=0"
              target="_blank"
              rel="noopener noreferrer"
              className={BUTTON_CLASS}
            >
              Open Bozeman Spreadsheet in Google Sheets
            </a>
          </div>
        </div>
      </div>
    </PageWrapper>
  );
}
