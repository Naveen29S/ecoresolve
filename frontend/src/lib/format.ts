import type { TicketStatus } from "@/lib/api";

const READABLE_FORMATTER = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  hour: "numeric",
  minute: "2-digit",
  hour12: true,
  timeZone: "Asia/Kolkata",
});

export function formatReadableDateTime(dateInput?: string | null): string {
  if (!dateInput) return "Just now";
  const parsed = new Date(dateInput);
  if (Number.isNaN(parsed.getTime())) return dateInput;
  return READABLE_FORMATTER.format(parsed);
}

export function formatStatusLabel(status: TicketStatus | string): string {
  switch (status) {
    case "Reported":
      return "Reported";
    case "Contact Resolved":
      return "Contact Found";
    case "Dispatched":
      return "Alert Sent";
    case "Assigned":
      return "Team Assigned";
    case "In Progress":
      return "Fixing Now";
    case "Resolved":
      return "Fixed";
    case "Verified":
      return "Verified";
    case "Escalated":
      return "Sent to Higher Authority";
    default:
      return status;
  }
}

export function formatHigherAuthorityAction(
  serviceSector: "public" | "private",
  portalName: string
): string {
  if (serviceSector === "public") return "Report to Govt Helpline (CPGRAMS)";
  if (portalName.toUpperCase().includes("FSSAI")) {
    return "Report to Food Safety (FSSAI)";
  }
  return "Report to Consumer Helpline (1915)";
}

export function formatStageLabel(stage: string): string {
  switch (stage) {
    case "Duplicate Merged":
      return "More Reports Combined";
    default:
      return formatStatusLabel(stage);
  }
}

export function formatVenueTypeLabel(venueType: string): string {
  const map: Record<string, string> = {
    public_university: "Public University",
    public_school: "Government School",
    public_hospital: "Government Hospital",
    public_subway: "Pedestrian Subway",
    public_road: "Public Street / Road",
    public_building: "Government Office",
    public_park: "Public Park",
    private_hostel_pg: "Private Hostel / PG",
    private_campus: "Private Campus",
    shopping_mall: "Shopping Mall",
    restaurant: "Restaurant",
    cafe: "Cafe / Bakery",
    supermarket: "Supermarket",
    party_hall: "Party / Banquet Hall",
    retail_dress_shop: "Retail Store",
    private_clinic: "Private Clinic",
    private_venue: "Private Business",
  };
  return map[venueType] || venueType.replaceAll("_", " ");
}

export function formatContactSourceLabel(source: string): string {
  switch (source) {
    case "google_places_and_website_parser":
      return "Verified via Google Maps & Website";
    case "google_places_and_ward_directory":
      return "Verified via Google Maps & City Directory";
    case "google_places_domain_fallback":
      return "Matched via Venue Website";
    case "google_places_phone_only":
      return "Verified via Google Maps (Phone)";
    case "google_geocoding_api":
      return "Verified via Google Maps Street Address";
    case "gps_openstreetmap_geocode":
      return "Resolved via Device GPS Address";
    case "pg_directory":
      return "Saved PG / Hostel Directory";
    case "official_directory":
    case "official_directory_ward_fallback":
      return "Official City & Campus Directory";
    case "not_found_manual_entry_required":
      return "Contact Not Listed Yet";
    default:
      return "Verified Contact Lookup";
  }
}

export function formatNotificationTitle(title: string): string {
  return title
    .replace(/\bSLA Breached\b/gi, "Late")
    .replace(/\bSLA\b/gi, "Target Time")
    .replace(/\bEscalated to\b/gi, "Sent to Higher Authority:")
    .replace(/\bEscalated\b/gi, "Sent to Higher Authority")
    .replace(/\bDispatched\b/gi, "Alert Sent")
    .replace(/\bECO-/g, "#ECO-");
}

export function formatNotificationMessage(msg: string): string {
  return msg
    .replace(/\bbreached its 2h Critical SLA\b/gi, "missed its 2-hour fix deadline")
    .replace(/\bbreached SLA\b/gi, "missed its fix deadline")
    .replace(/\bSLA\b/gi, "target time")
    .replace(/\bwas escalated to\b/gi, "was sent to higher authority:")
    .replace(/\bescalated to\b/gi, "sent to higher authority:")
    .replace(/\bdispatched\b/gi, "notified");
}
