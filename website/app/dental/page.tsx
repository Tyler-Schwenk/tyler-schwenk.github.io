import DentalRecordsPage from "@/components/dental/DentalRecordsPage";

/**
 * /dental: tyler's dental records, behind the admin login or a share link. the page itself
 * holds nothing private; everything's loaded from the backend once the visitor's let in.
 *
 * @returns {JSX.Element} the page.
 */
export default function DentalPage() {
  return <DentalRecordsPage />;
}
