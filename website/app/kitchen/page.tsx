"use client";

import PageWrapper from "@/components/PageWrapper";
import Image from "next/image";
import KitchenWindow from "@/components/kitchen/KitchenWindow";
import RecipeBrowser from "@/components/kitchen/RecipeBrowser";

const COOKBOOK_PDF_URL = "https://drive.google.com/file/d/13BWPrmZUnqTKYk3aeeXbBb_ateAsxtT5/view?usp=sharing";

/**
 * The Kitchen -- a recipe box you can add to from your phone, plus the
 * original friends-and-family cookbook PDF. Styled per the retro
 * desktop-OS design system in website/docs/themes/cookbook.md.
 *
 * @returns {JSX.Element} The Kitchen page.
 */
export default function Kitchen() {
  return (
    <PageWrapper>
      <div
        className="kitchen-theme min-h-screen bg-cover bg-center bg-fixed py-10 md:py-16"
        style={{ backgroundImage: "url('/images/woodbackground.jpg')" }}
      >
        <div className="container mx-auto px-4 md:px-6 max-w-4xl space-y-6">
          <h1 className="text-3xl md:text-4xl font-medium text-[var(--k-white)] text-center font-[family-name:var(--k-font-serif)] drop-shadow-[2px_2px_0_rgba(56,28,0,0.35)]">
            The Kitchen
          </h1>

          <KitchenWindow title="Download the Cookbook" floating>
            <div className="flex flex-col sm:flex-row items-center gap-5 sm:gap-7">
              <Image
                src="/images/recipies.png"
                alt="cover of the cookbook, Recipes from Friends and Friends of Friends"
                width={320}
                height={240}
                className="w-full max-w-[260px] sm:w-[220px] h-auto shrink-0 rounded-[3px] border border-[var(--k-border-default)]"
              />
              <div className="text-center sm:text-left">
                <h2 className="text-xl md:text-[22px] font-medium text-[var(--k-heading)] font-[family-name:var(--k-font-serif)] mb-2">
                  Recipes from Friends and Friends of Friends
                </h2>
                <p className="text-[15px] text-[var(--k-body)] mb-5 font-[family-name:var(--k-font-sans)]">
                  The whole cookbook, collected from friends and friends of friends, as a PDF.
                </p>
                <a
                  href={COOKBOOK_PDF_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center rounded-[3px] border border-[var(--k-border-default-strong)] bg-[var(--k-button-secondary)] px-[18px] py-[9px] text-sm font-medium text-[var(--k-white)] font-[family-name:var(--k-font-sans)] transition-colors duration-[120ms] hover:bg-[var(--k-brand-strong)] active:translate-y-px active:shadow-[inset_0_2px_4px_var(--k-inset-press)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--k-border-brand)]"
                >
                  View / Download PDF
                </a>
              </div>
            </div>
          </KitchenWindow>

          <RecipeBrowser />
        </div>
      </div>
    </PageWrapper>
  );
}
