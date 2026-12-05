export type ServiceSector = "public" | "private";
export type SectorFilter = "all" | "public" | "private";
export type PriorityLevel = "Critical" | "Urgent" | "High" | "Medium" | "Low";
export type TicketStatus =
  | "Reported"
  | "Contact Resolved"
  | "Dispatched"
  | "Assigned"
  | "In Progress"
  | "Resolved"
  | "Verified"
  | "Escalated";

export interface TicketLocation {
  place_id: string;
  venue_name: string;
  formatted_address: string;
  lat: number;
  lng: number;
}

export interface PhoneEntry {
  label: string;
  number: string;
}

export interface VenueContact {
  official_phone: string | null;
  additional_phones?: PhoneEntry[];
  official_email: string | null;
  website_uri: string | null;
  contact_source: string;
  secondary_emails?: string[];
  ward_name?: string | null;
}

export interface DispatchInfo {
  email_dispatched: boolean;
  dispatch_timestamp: string | null;
  escalation_portal: string;
  escalation_url: string;
  escalation_helpline?: string | null;
  mailto_link?: string | null;
  tel_link?: string | null;
  dispatch_count?: number;
}

export interface DuplicateCluster {
  is_merged: boolean;
  merged_report_count: number;
  master_ticket_id: string;
}

export interface EcoImpact {
  resource_type: "water" | "electricity" | "none";
  estimated_waste_per_hour: number;
  unit: string;
  total_saved_estimate: number;
}

export interface SlaInfo {
  deadline_iso: string;
  is_breached: boolean;
  escalation_level: number;
}

export interface TimelineEvent {
  stage: string;
  timestamp: string;
  actor: string;
  note: string;
}

export interface Ticket {
  ticket_id: string;
  service_sector: ServiceSector;
  venue_type: string;
  title: string;
  description: string;
  category: string;
  assigned_authority: string;
  priority: PriorityLevel;
  priority_score: number;
  status: TicketStatus;
  location: TicketLocation;
  venue_contact: VenueContact;
  dispatch: DispatchInfo;
  duplicate_cluster: DuplicateCluster;
  eco_impact: EcoImpact;
  sla: SlaInfo;
  photo_url?: string | null;
  proof_photo_url?: string | null;
  voice_transcript?: string | null;
  reporter_email?: string | null;
  ai_analysis?: Record<string, unknown> | null;
  timeline: TimelineEvent[];
  created_at: string;
  updated_at: string;
  resolved_at?: string | null;
}

export interface AnalyticsKpis {
  total_tickets: number;
  open_tickets: number;
  resolved_tickets: number;
  duplicates_merged: number;
  total_reports_received: number;
  water_saved_liters: number;
  power_saved_kwh: number;
  active_waste_water_per_hour: number;
  active_waste_power_per_hour: number;
  official_dispatches_count: number;
  sla_on_time_percent: number;
  avg_resolution_hours: number;
}

export interface SectorMetrics {
  sector: ServiceSector;
  total_tickets: number;
  open_tickets: number;
  resolved_tickets: number;
  sla_on_time_percent: number;
  avg_resolution_hours: number;
  water_saved_liters: number;
  power_saved_kwh: number;
}

export interface RecurringFaultItem {
  category: string;
  count: number;
  public_count: number;
  private_count: number;
  avg_priority_score: number;
}

export interface DepartmentScorecardItem {
  authority: string;
  service_sector: ServiceSector;
  total_tickets: number;
  resolved_tickets: number;
  sla_on_time_percent: number;
  avg_resolution_hours: number;
}

export interface HotspotPin {
  ticket_id: string;
  title: string;
  venue_name: string;
  service_sector: ServiceSector;
  category: string;
  priority: PriorityLevel;
  priority_score: number;
  status: TicketStatus;
  lat: number;
  lng: number;
  merged_report_count: number;
}

export interface EcoTimelinePoint {
  date: string;
  water_saved_liters: number;
  power_saved_kwh: number;
}

export interface AnalyticsResponse {
  sector_filter: string;
  kpis: AnalyticsKpis;
  sector_breakdown: SectorMetrics[];
  recurring_faults: RecurringFaultItem[];
  department_scorecard: DepartmentScorecardItem[];
  hotspots: HotspotPin[];
  eco_timeline: EcoTimelinePoint[];
}

export interface NotificationItem {
  id: string;
  ticket_id: string;
  service_sector: ServiceSector;
  type: string;
  title: string;
  message: string;
  is_read: boolean;
  created_at: string;
}

export interface NotificationListResponse {
  notifications: NotificationItem[];
  unread_count: number;
}

export interface PlaceCandidate {
  place_id: string;
  venue_name: string;
  formatted_address: string;
  primary_type: string;
  service_sector: ServiceSector;
  venue_type: string;
  lat: number;
  lng: number;
  official_phone?: string | null;
  official_email?: string | null;
  website_uri?: string | null;
}

export interface PlaceResolveResponse {
  place_id: string;
  venue_name: string;
  formatted_address: string;
  primary_type: string;
  service_sector: ServiceSector;
  venue_type: string;
  lat: number;
  lng: number;
  venue_contact: VenueContact;
  assigned_authority: string;
  escalation_portal: string;
  escalation_url: string;
  escalation_helpline: string;
  from_cache: boolean;
  candidates: PlaceCandidate[];
}

export interface DispatchRecord {
  dispatch_id: string;
  ticket_id: string;
  channel: string;
  delivery_status: string;
  recipient_email?: string | null;
  recipient_phone?: string | null;
  sender_email?: string | null;
  attachment_name?: string | null;
  has_attachment?: boolean;
  subject: string;
  body_text: string;
  mailto_link: string;
  tel_link?: string | null;
  whatsapp_link?: string | null;
  evidence_pack_pdf_url?: string | null;
  escalation_portal: string;
  escalation_url: string;
  escalation_helpline: string;
  timestamp: string;
}

export interface AuthSession {
  token: string;
  email: string;
  name: string;
  role: string;
  smtp_host?: string | null;
  smtp_port: number;
  has_smtp_credentials: boolean;
  created_at: string;
}

export interface LoginPayload {
  email: string;
  name?: string;
  role?: string;
  smtp_host?: string;
  smtp_port?: number;
  smtp_password?: string;
  smtp_use_tls?: boolean;
}

export interface EmailDraftResponse {
  ticket_id: string;
  subject: string;
  body_text: string;
  recipient_email?: string | null;
  sender_email?: string | null;
  sender_name?: string | null;
  attachment_name?: string | null;
  attachment_url?: string | null;
  has_attachment: boolean;
  draft_mode: string;
  mailto_link: string;
}

export interface BoundingBoxDetection {
  box_2d: number[];
  label: string;
  confidence: number;
}

export interface AITriageResult {
  service_sector: ServiceSector;
  venue_type: string;
  category: string;
  title: string;
  summary: string;
  priority: PriorityLevel;
  priority_score: number;
  safety_risk: string;
  assigned_authority: string;
  resource_type: "water" | "electricity" | "none";
  estimated_waste_per_hour: number;
  eco_unit: string;
  voice_transcript?: string | null;
  bounding_boxes: BoundingBoxDetection[];
  confidence: number;
  triage_mode: string;
}

export interface DispatchLinks {
  mailto_link: string;
  tel_link?: string | null;
  whatsapp_link?: string | null;
  evidence_pack_pdf_url?: string | null;
  escalation_portal: string;
  escalation_url: string;
  escalation_helpline: string;
}

export interface IssueCreateResponse {
  ticket: Ticket;
  is_duplicate_merged: boolean;
  merge_reason?: string | null;
  ai_triage: AITriageResult;
  dispatch_links: DispatchLinks;
}

export interface TicketDetailResponse {
  ticket: Ticket;
  dispatches: DispatchRecord[];
  reports: Record<string, unknown>[];
}

const rawApiBase = (process.env.NEXT_PUBLIC_API_BASE_URL || "").trim();
const normalizedApiBase =
  rawApiBase && !/^https?:\/\//i.test(rawApiBase)
    ? `https://${rawApiBase}`
    : rawApiBase;

export const API_BASE_URL = (
  normalizedApiBase || "http://localhost:8000"
).replace(/\/$/, "");

async function apiRequest(url: string, init?: RequestInit): Promise<Response> {
  try {
    return await fetch(url, init);
  } catch (err) {
    const isNetwork =
      err instanceof TypeError ||
      (err instanceof Error && /failed to fetch|networkerror|load failed/i.test(err.message));
    if (isNetwork) {
      throw new Error(
        `Cannot reach server (${API_BASE_URL}). Check that the backend is running, or wait 20–30s if Render free tier is waking up.`
      );
    }
    throw err instanceof Error ? err : new Error("Network request failed.");
  }
}

export async function checkBackendHealth(): Promise<boolean> {
  try {
    const res = await fetch(`${API_BASE_URL}/api/health`, { cache: "no-store" });
    return res.ok;
  } catch {
    return false;
  }
}

export function buildMediaUrl(path?: string | null): string | null {
  if (!path) return null;
  if (path.startsWith("http://") || path.startsWith("https://") || path.startsWith("data:")) {
    return path;
  }
  return `${API_BASE_URL}${path.startsWith("/") ? "" : "/"}${path}`;
}

export interface ApiResult<T> {
  data: T;
  isLive: boolean;
}

// Offline preview dataset matching backend/db/seed_data.py when backend :8000 is not running
const PREVIEW_TICKETS: Ticket[] = [
  {
    ticket_id: "ECO-2042",
    service_sector: "public",
    venue_type: "public_subway",
    title: "Flooded Pedestrian Subway & Failing Drainage Pump at Kathipara",
    description: "Knee-deep stormwater pooling inside pedestrian underpass with exposed electrical pump junction.",
    category: "Roads / Infrastructure",
    assigned_authority: "GCC Stormwater & Highways Engineering Wing",
    priority: "Critical",
    priority_score: 96,
    status: "Dispatched",
    location: {
      place_id: "ChIJ_public_kathipara_subway",
      venue_name: "Guindy Kathipara Pedestrian Subway",
      formatted_address: "Kathipara Junction Underpass, Guindy, Chennai, Tamil Nadu 600032",
      lat: 13.0074,
      lng: 80.2038,
    },
    venue_contact: {
      official_phone: "1913",
      official_email: "stormwater.zone13@chennaicorporation.gov.in",
      website_uri: "https://chennaicorporation.gov.in",
      contact_source: "official_directory",
      ward_name: "Zone 13 · Ward 170 (Guindy & Adyar)",
    },
    dispatch: {
      email_dispatched: true,
      dispatch_timestamp: "2026-12-04T11:55:00+05:30",
      escalation_portal: "CPGRAMS (Centralized Public Grievance Portal)",
      escalation_url: "https://pgportal.gov.in/",
      escalation_helpline: "1913",
    },
    duplicate_cluster: { is_merged: true, merged_report_count: 9, master_ticket_id: "ECO-2042" },
    eco_impact: { resource_type: "water", estimated_waste_per_hour: 120, unit: "liters", total_saved_estimate: 180 },
    sla: { deadline_iso: "2026-12-04T14:40:00+05:30", is_breached: false, escalation_level: 0 },
    timeline: [],
    created_at: "2026-12-04T11:50:00+05:30",
    updated_at: "2026-12-04T12:15:00+05:30",
  },
  {
    ticket_id: "ECO-2051",
    service_sector: "private",
    venue_type: "restaurant",
    title: "Kitchen Grease-Trap Backflow & Pest Hygiene Violation at Spice Garden",
    description: "Uncovered kitchen drain overflowing near food-prep counter; ignored initial 2h warning.",
    category: "Food Safety / Hygiene",
    assigned_authority: "Spice Garden Restaurant Management",
    priority: "Critical",
    priority_score: 95,
    status: "Escalated",
    location: {
      place_id: "ChIJ_private_spice_garden",
      venue_name: "Spice Garden Family Restaurant",
      formatted_address: "48 Velachery Bypass Rd, Guindy, Chennai, Tamil Nadu 600042",
      lat: 12.9985,
      lng: 80.2194,
    },
    venue_contact: {
      official_phone: "+91 44 2245 8899",
      official_email: "feedback@spicegarden-demo.in",
      website_uri: "https://spicegarden-demo.in",
      contact_source: "google_places_and_website_parser",
    },
    dispatch: {
      email_dispatched: true,
      dispatch_timestamp: "2026-12-04T08:15:00+05:30",
      escalation_portal: "FSSAI Food Safety Connect (1800112100)",
      escalation_url: "https://fssai.gov.in/food-safety-connect",
      escalation_helpline: "1800112100",
    },
    duplicate_cluster: { is_merged: true, merged_report_count: 5, master_ticket_id: "ECO-2051" },
    eco_impact: { resource_type: "water", estimated_waste_per_hour: 18, unit: "liters", total_saved_estimate: 0 },
    sla: { deadline_iso: "2026-12-04T10:15:00+05:30", is_breached: true, escalation_level: 1 },
    timeline: [],
    created_at: "2026-12-04T08:10:00+05:30",
    updated_at: "2026-12-04T10:20:00+05:30",
  },
  {
    ticket_id: "ECO-2048",
    service_sector: "private",
    venue_type: "private_hostel_pg",
    title: "Continuous Overhead Water Tank Overflow at Sunrise Men's PG",
    description: "Broken float valve causing 45L/hour rooftop water spillage down external stairwell.",
    category: "Plumbing / Water",
    assigned_authority: "Sunrise Men's PG Management",
    priority: "Urgent",
    priority_score: 92,
    status: "Dispatched",
    location: {
      place_id: "ChIJ_sample_sunrise_pg",
      venue_name: "Sunrise Men's PG & Hostel",
      formatted_address: "14 Anna Salai, Guindy, Chennai, Tamil Nadu 600032",
      lat: 13.0067,
      lng: 80.2206,
    },
    venue_contact: {
      official_phone: "+91 44 2234 5678",
      official_email: "support@sunrisepg-demo.in",
      website_uri: "https://sunrisepg-demo.in",
      contact_source: "google_places_and_website_parser",
    },
    dispatch: {
      email_dispatched: true,
      dispatch_timestamp: "2026-12-04T11:20:00+05:30",
      escalation_portal: "National Consumer Helpline (1915)",
      escalation_url: "https://consumerhelpline.gov.in/",
      escalation_helpline: "1915",
    },
    duplicate_cluster: { is_merged: true, merged_report_count: 7, master_ticket_id: "ECO-2048" },
    eco_impact: { resource_type: "water", estimated_waste_per_hour: 45, unit: "liters", total_saved_estimate: 315 },
    sla: { deadline_iso: "2026-12-04T15:20:00+05:30", is_breached: false, escalation_level: 0 },
    timeline: [],
    created_at: "2026-12-04T11:16:00+05:30",
    updated_at: "2026-12-04T11:45:00+05:30",
  },
  {
    ticket_id: "ECO-2041",
    service_sector: "public",
    venue_type: "public_university",
    title: "Main Water Supply Pipe Burst at Anna University Block C",
    description: "Pressurized 4-inch riser pipe leaking continuously near Civil Engineering Block C corridor.",
    category: "Plumbing / Water",
    assigned_authority: "Anna University Estate & Plumbing Dept",
    priority: "Urgent",
    priority_score: 91,
    status: "In Progress",
    location: {
      place_id: "ChIJ_public_anna_univ_block_c",
      venue_name: "Anna University Guindy Campus - Block C",
      formatted_address: "12 Sardar Patel Rd, Guindy, Chennai, Tamil Nadu 600025",
      lat: 13.0109,
      lng: 80.2354,
    },
    venue_contact: {
      official_phone: "+91 44 2235 7004",
      official_email: "estates.maintenance@annauniv.edu",
      website_uri: "https://www.annauniv.edu",
      contact_source: "official_directory",
      ward_name: "Zone 13 · Ward 170 (Guindy & Adyar)",
    },
    dispatch: {
      email_dispatched: true,
      dispatch_timestamp: "2026-12-04T10:45:00+05:30",
      escalation_portal: "CPGRAMS (Centralized Public Grievance Portal)",
      escalation_url: "https://pgportal.gov.in/",
      escalation_helpline: "1913",
    },
    duplicate_cluster: { is_merged: true, merged_report_count: 5, master_ticket_id: "ECO-2041" },
    eco_impact: { resource_type: "water", estimated_waste_per_hour: 60, unit: "liters", total_saved_estimate: 240 },
    sla: { deadline_iso: "2026-12-04T14:40:00+05:30", is_breached: false, escalation_level: 0 },
    timeline: [],
    created_at: "2026-12-04T10:40:00+05:30",
    updated_at: "2026-12-04T11:25:00+05:30",
  },
  {
    ticket_id: "ECO-2044",
    service_sector: "public",
    venue_type: "public_hospital",
    title: "Outpatient Ward Washroom Drainage Overflow at Govt General Hospital",
    description: "Blocked floor drain and running flush valve causing stagnation near OPD waiting hall.",
    category: "Sanitation / Waste",
    assigned_authority: "Govt Hospital Sanitation & PWD Engineering Cell",
    priority: "Urgent",
    priority_score: 89,
    status: "Dispatched",
    location: {
      place_id: "ChIJ_public_rgggh_hospital",
      venue_name: "Rajiv Gandhi Government General Hospital",
      formatted_address: "EVR Periyar Salai, Park Town, Chennai, Tamil Nadu 600003",
      lat: 13.0812,
      lng: 80.2764,
    },
    venue_contact: {
      official_phone: "+91 44 2530 5000",
      official_email: "rmo.grievance@rgggh.tn.gov.in",
      website_uri: "https://www.mmc.ac.in",
      contact_source: "official_directory",
      ward_name: "Zone 5 · Ward 58 (Park Town & Central)",
    },
    dispatch: {
      email_dispatched: true,
      dispatch_timestamp: "2026-12-04T11:10:00+05:30",
      escalation_portal: "Swachh City & CPGRAMS Municipal Portal",
      escalation_url: "https://pgportal.gov.in/",
      escalation_helpline: "1913 / 155304",
    },
    duplicate_cluster: { is_merged: true, merged_report_count: 6, master_ticket_id: "ECO-2044" },
    eco_impact: { resource_type: "water", estimated_waste_per_hour: 25, unit: "liters", total_saved_estimate: 75 },
    sla: { deadline_iso: "2026-12-04T15:05:00+05:30", is_breached: false, escalation_level: 0 },
    timeline: [],
    created_at: "2026-12-04T11:05:00+05:30",
    updated_at: "2026-12-04T11:30:00+05:30",
  },
  {
    ticket_id: "ECO-2053",
    service_sector: "private",
    venue_type: "supermarket",
    title: "Dairy Chiller Aisle 4 Compressor Failure & Spoiled Stock Leakage",
    description: "Refrigerated dairy display running warm at 14°C with gasket frost melt spilling into aisle.",
    category: "Food Safety / Hygiene",
    assigned_authority: "FreshMart Store Cold-Chain & Quality Team",
    priority: "Urgent",
    priority_score: 87,
    status: "Assigned",
    location: {
      place_id: "ChIJ_private_freshmart_supermarket",
      venue_name: "FreshMart Express Supermarket",
      formatted_address: "22 LB Road, Adyar, Chennai, Tamil Nadu 600020",
      lat: 13.0012,
      lng: 80.2565,
    },
    venue_contact: {
      official_phone: "+91 44 2441 7766",
      official_email: "customercare@freshmart-demo.in",
      website_uri: "https://freshmart-demo.in",
      contact_source: "google_places_and_website_parser",
    },
    dispatch: {
      email_dispatched: true,
      dispatch_timestamp: "2026-12-04T11:25:00+05:30",
      escalation_portal: "FSSAI Food Safety Connect (1800112100)",
      escalation_url: "https://fssai.gov.in/food-safety-connect",
      escalation_helpline: "1800112100",
    },
    duplicate_cluster: { is_merged: true, merged_report_count: 3, master_ticket_id: "ECO-2053" },
    eco_impact: { resource_type: "electricity", estimated_waste_per_hour: 3, unit: "kWh", total_saved_estimate: 12 },
    sla: { deadline_iso: "2026-12-04T15:20:00+05:30", is_breached: false, escalation_level: 0 },
    timeline: [],
    created_at: "2026-12-04T11:20:00+05:30",
    updated_at: "2026-12-04T11:45:00+05:30",
  },
  {
    ticket_id: "ECO-2050",
    service_sector: "private",
    venue_type: "shopping_mall",
    title: "West Atrium Escalator Fault & Blocked Fire-Exit Corridor",
    description: "Stalled escalator motor drawing idle current while storage crates obstruct emergency exit B2.",
    category: "Classroom / Facility",
    assigned_authority: "Phoenix Mall Operations & Fire Safety Desk",
    priority: "High",
    priority_score: 84,
    status: "Dispatched",
    location: {
      place_id: "ChIJ_private_phoenix_mall",
      venue_name: "Phoenix Marketcity Mall",
      formatted_address: "142 Velachery Main Rd, Indira Gandhi Nagar, Chennai, Tamil Nadu 600042",
      lat: 12.9916,
      lng: 80.2167,
    },
    venue_contact: {
      official_phone: "+91 44 6651 3007",
      official_email: "guestcare@phoenixmarketcity-demo.in",
      website_uri: "https://www.phoenixmarketcity.com",
      contact_source: "google_places_and_website_parser",
    },
    dispatch: {
      email_dispatched: true,
      dispatch_timestamp: "2026-12-04T11:00:00+05:30",
      escalation_portal: "National Consumer Helpline (1915)",
      escalation_url: "https://consumerhelpline.gov.in/",
      escalation_helpline: "1915",
    },
    duplicate_cluster: { is_merged: true, merged_report_count: 3, master_ticket_id: "ECO-2050" },
    eco_impact: { resource_type: "electricity", estimated_waste_per_hour: 3.5, unit: "kWh", total_saved_estimate: 14 },
    sla: { deadline_iso: "2026-12-04T18:55:00+05:30", is_breached: false, escalation_level: 0 },
    timeline: [],
    created_at: "2026-12-04T10:55:00+05:30",
    updated_at: "2026-12-04T11:20:00+05:30",
  },
  {
    ticket_id: "ECO-2049",
    service_sector: "private",
    venue_type: "private_campus",
    title: "Tech Park Lab Wing HVAC Chiller Short-Cycling & Power Surge",
    description: "Faulty rooftop HVAC thermostat wasting 6.5 kWh/hr and overheating computer lab racks.",
    category: "Electrical",
    assigned_authority: "SRM Campus Facilities & Energy Team",
    priority: "High",
    priority_score: 81,
    status: "In Progress",
    location: {
      place_id: "ChIJ_private_srm_campus",
      venue_name: "SRM Institute Private Campus - Tech Park",
      formatted_address: "SRM Nagar, Potheri, Kattankulathur, Tamil Nadu 603203",
      lat: 12.823,
      lng: 80.0444,
    },
    venue_contact: {
      official_phone: "+91 44 2741 7000",
      official_email: "facility.helpdesk@srmist-demo.edu.in",
      website_uri: "https://www.srmist.edu.in",
      contact_source: "google_places_and_website_parser",
    },
    dispatch: {
      email_dispatched: true,
      dispatch_timestamp: "2026-12-04T09:40:00+05:30",
      escalation_portal: "National Consumer Helpline (1915)",
      escalation_url: "https://consumerhelpline.gov.in/",
      escalation_helpline: "1915",
    },
    duplicate_cluster: { is_merged: true, merged_report_count: 4, master_ticket_id: "ECO-2049" },
    eco_impact: { resource_type: "electricity", estimated_waste_per_hour: 6.5, unit: "kWh", total_saved_estimate: 39 },
    sla: { deadline_iso: "2026-12-04T17:35:00+05:30", is_breached: false, escalation_level: 0 },
    timeline: [],
    created_at: "2026-12-04T09:35:00+05:30",
    updated_at: "2026-12-04T10:20:00+05:30",
  },
  {
    ticket_id: "ECO-2043",
    service_sector: "public",
    venue_type: "public_road",
    title: "Deep Road Pothole & Faulty LED Streetlight Array on Anna Salai",
    description: "Wide carriageway pothole causing traffic bottleneck plus 3 daytime-stuck streetlights.",
    category: "Roads / Infrastructure",
    assigned_authority: "Municipal Roads & Streetlight Division",
    priority: "High",
    priority_score: 78,
    status: "Assigned",
    location: {
      place_id: "ChIJ_public_anna_salai_road",
      venue_name: "Anna Salai Arterial Road Segment 4",
      formatted_address: "Anna Salai near Little Mount Signal, Chennai, Tamil Nadu 600015",
      lat: 13.0148,
      lng: 80.2244,
    },
    venue_contact: {
      official_phone: "1913",
      official_email: "roads.zone13@chennaicorporation.gov.in",
      website_uri: "https://chennaicorporation.gov.in",
      contact_source: "official_directory",
      ward_name: "Zone 13 · Ward 170 (Guindy & Adyar)",
    },
    dispatch: {
      email_dispatched: true,
      dispatch_timestamp: "2026-12-04T09:15:00+05:30",
      escalation_portal: "CPGRAMS (Centralized Public Grievance Portal)",
      escalation_url: "https://pgportal.gov.in/",
      escalation_helpline: "1913",
    },
    duplicate_cluster: { is_merged: true, merged_report_count: 4, master_ticket_id: "ECO-2043" },
    eco_impact: { resource_type: "electricity", estimated_waste_per_hour: 0.8, unit: "kWh", total_saved_estimate: 6.4 },
    sla: { deadline_iso: "2026-12-04T17:10:00+05:30", is_breached: false, escalation_level: 0 },
    timeline: [],
    created_at: "2026-12-04T09:10:00+05:30",
    updated_at: "2026-12-04T09:35:00+05:30",
  },
  {
    ticket_id: "ECO-2046",
    service_sector: "public",
    venue_type: "public_building",
    title: "Overflowing Public Compactor Bin Outside Guindy Taluk Office",
    description: "Uncollected mixed municipal waste blocking pedestrian entrance at Guindy Taluk Office.",
    category: "Sanitation / Waste",
    assigned_authority: "GCC Solid Waste & Civic Facility Unit",
    priority: "Medium",
    priority_score: 58,
    status: "Reported",
    location: {
      place_id: "ChIJ_public_guindy_taluk_office",
      venue_name: "Guindy Taluk Government Office",
      formatted_address: "GST Road, Guindy Industrial Estate, Chennai, Tamil Nadu 600032",
      lat: 13.0089,
      lng: 80.2121,
    },
    venue_contact: {
      official_phone: "+91 44 2250 1402",
      official_email: "tahsildar.guindy@tn.gov.in",
      website_uri: "https://chennai.nic.in",
      contact_source: "official_directory",
      ward_name: "Zone 13 · Ward 170 (Guindy & Adyar)",
    },
    dispatch: {
      email_dispatched: false,
      dispatch_timestamp: null,
      escalation_portal: "Swachh City & CPGRAMS Municipal Portal",
      escalation_url: "https://pgportal.gov.in/",
      escalation_helpline: "1913 / 155304",
    },
    duplicate_cluster: { is_merged: true, merged_report_count: 2, master_ticket_id: "ECO-2046" },
    eco_impact: { resource_type: "none", estimated_waste_per_hour: 0, unit: "none", total_saved_estimate: 0 },
    sla: { deadline_iso: "2026-12-05T10:15:00+05:30", is_breached: false, escalation_level: 0 },
    timeline: [],
    created_at: "2026-12-04T10:15:00+05:30",
    updated_at: "2026-12-04T10:40:00+05:30",
  },
  {
    ticket_id: "ECO-2052",
    service_sector: "private",
    venue_type: "party_hall",
    title: "Banquet Hall Split AC Condenser Leakage & Generator Load Fault",
    description: "Heavy AC condensation dripping onto foyer lighting panel; repaired after 3h dispatch.",
    category: "Electrical",
    assigned_authority: "Royal Orchid Venue Engineering & Management",
    priority: "High",
    priority_score: 76,
    status: "Resolved",
    location: {
      place_id: "ChIJ_private_royal_orchid_hall",
      venue_name: "Royal Orchid Party & Marriage Hall",
      formatted_address: "89 North Usman Rd, T. Nagar, Chennai, Tamil Nadu 600017",
      lat: 13.0446,
      lng: 80.2339,
    },
    venue_contact: {
      official_phone: "+91 44 2815 4422",
      official_email: "bookings@royalorchidhall-demo.in",
      website_uri: "https://royalorchidhall-demo.in",
      contact_source: "google_places_and_website_parser",
    },
    dispatch: {
      email_dispatched: true,
      dispatch_timestamp: "2026-12-04T01:15:00+05:30",
      escalation_portal: "National Consumer Helpline (1915)",
      escalation_url: "https://consumerhelpline.gov.in/",
      escalation_helpline: "1915",
    },
    duplicate_cluster: { is_merged: true, merged_report_count: 2, master_ticket_id: "ECO-2052" },
    eco_impact: { resource_type: "electricity", estimated_waste_per_hour: 4.2, unit: "kWh", total_saved_estimate: 67.2 },
    sla: { deadline_iso: "2026-12-04T09:10:00+05:30", is_breached: false, escalation_level: 0 },
    timeline: [],
    created_at: "2026-12-04T01:10:00+05:30",
    updated_at: "2026-12-04T04:40:00+05:30",
    resolved_at: "2026-12-04T04:40:00+05:30",
  },
  {
    ticket_id: "ECO-2045",
    service_sector: "public",
    venue_type: "public_school",
    title: "Classroom Switchboard Short-Circuit at Saidapet Govt High School",
    description: "Damaged main isolator keeping 12 classroom tube lights and fans stuck on overnight.",
    category: "Electrical",
    assigned_authority: "PWD School Electrical & Infrastructure Wing",
    priority: "High",
    priority_score: 74,
    status: "Resolved",
    location: {
      place_id: "ChIJ_public_govt_school_saidapet",
      venue_name: "Government Higher Secondary School, Saidapet",
      formatted_address: "38 Anna Salai, Saidapet, Chennai, Tamil Nadu 600015",
      lat: 13.0213,
      lng: 80.2231,
    },
    venue_contact: {
      official_phone: "+91 44 2435 1180",
      official_email: "hm.ghss.saidapet@tnschools.gov.in",
      website_uri: "https://tnschools.gov.in",
      contact_source: "official_directory",
      ward_name: "Zone 13 · Ward 170 (Guindy & Adyar)",
    },
    dispatch: {
      email_dispatched: true,
      dispatch_timestamp: "2026-12-03T19:15:00+05:30",
      escalation_portal: "CPGRAMS (Centralized Public Grievance Portal)",
      escalation_url: "https://pgportal.gov.in/",
      escalation_helpline: "1913",
    },
    duplicate_cluster: { is_merged: true, merged_report_count: 3, master_ticket_id: "ECO-2045" },
    eco_impact: { resource_type: "electricity", estimated_waste_per_hour: 2.4, unit: "kWh", total_saved_estimate: 57.6 },
    sla: { deadline_iso: "2026-12-04T03:10:00+05:30", is_breached: false, escalation_level: 0 },
    timeline: [],
    created_at: "2026-12-03T19:10:00+05:30",
    updated_at: "2026-12-03T23:10:00+05:30",
    resolved_at: "2026-12-03T23:10:00+05:30",
  },
];

const PREVIEW_NOTIFICATIONS: NotificationItem[] = [
  {
    id: "NTF-SEED-1",
    ticket_id: "ECO-2051",
    service_sector: "private",
    type: "sla_breach",
    title: "Late — Sent to Food Safety (FSSAI)",
    message: "Spice Garden Family Restaurant (ECO-2051) missed its 2-hour fix deadline and was sent to FSSAI Food Safety Connect.",
    is_read: false,
    created_at: "2026-12-04T12:40:00+05:30",
  },
  {
    id: "NTF-SEED-2",
    ticket_id: "ECO-2042",
    service_sector: "public",
    type: "merge",
    title: "9 Reports Merged at Kathipara Subway",
    message: "Duplicate flooding reports merged into master ticket ECO-2042 (Critical · Stormwater Wing dispatched).",
    is_read: false,
    created_at: "2026-12-04T12:25:00+05:30",
  },
  {
    id: "NTF-SEED-3",
    ticket_id: "ECO-2048",
    service_sector: "private",
    type: "dispatch",
    title: "Official Email Dispatched to Sunrise Men's PG",
    message: "7 merged reports of 45L/hr tank overflow sent to support@sunrisepg-demo.in (+91 44 2234 5678).",
    is_read: false,
    created_at: "2026-12-04T12:10:00+05:30",
  },
  {
    id: "NTF-SEED-4",
    ticket_id: "ECO-2045",
    service_sector: "public",
    type: "resolved",
    title: "Fault Resolved · 57.6 kWh Saved",
    message: "Saidapet Govt High School electrical fault fixed by PWD Wing.",
    is_read: false,
    created_at: "2026-12-04T11:00:00+05:30",
  },
];

function computeOfflineAnalytics(sector: SectorFilter): AnalyticsResponse {
  const filtered =
    sector === "all"
      ? PREVIEW_TICKETS
      : PREVIEW_TICKETS.filter((t) => t.service_sector === sector);

  const sectorStats = (sec: ServiceSector): SectorMetrics => {
    const items = PREVIEW_TICKETS.filter((t) => t.service_sector === sec);
    const resolved = items.filter((t) => t.status === "Resolved" || t.status === "Verified");
    const onTime = items.filter((t) => !t.sla.is_breached).length;
    return {
      sector: sec,
      total_tickets: items.length,
      open_tickets: items.length - resolved.length,
      resolved_tickets: resolved.length,
      sla_on_time_percent: items.length ? Number(((onTime / items.length) * 100).toFixed(1)) : 100,
      avg_resolution_hours: sec === "public" ? 4.0 : 3.5,
      water_saved_liters: Number(
        items
          .filter((t) => t.eco_impact.resource_type === "water")
          .reduce((acc, t) => acc + t.eco_impact.total_saved_estimate, 0)
          .toFixed(1)
      ),
      power_saved_kwh: Number(
        items
          .filter((t) => t.eco_impact.resource_type === "electricity")
          .reduce((acc, t) => acc + t.eco_impact.total_saved_estimate, 0)
          .toFixed(1)
      ),
    };
  };

  const catMap = new Map<string, Ticket[]>();
  for (const t of filtered) {
    const list = catMap.get(t.category) || [];
    list.push(t);
    catMap.set(t.category, list);
  }

  const recurring_faults: RecurringFaultItem[] = Array.from(catMap.entries())
    .map(([category, items]) => ({
      category,
      count: items.length,
      public_count: items.filter((i) => i.service_sector === "public").length,
      private_count: items.filter((i) => i.service_sector === "private").length,
      avg_priority_score: Number(
        (items.reduce((s, i) => s + i.priority_score, 0) / items.length).toFixed(1)
      ),
    }))
    .sort((a, b) => b.count - a.count);

  const waterSaved = Number(
    filtered
      .filter((t) => t.eco_impact.resource_type === "water")
      .reduce((acc, t) => acc + t.eco_impact.total_saved_estimate, 0)
      .toFixed(1)
  );
  const powerSaved = Number(
    filtered
      .filter((t) => t.eco_impact.resource_type === "electricity")
      .reduce((acc, t) => acc + t.eco_impact.total_saved_estimate, 0)
      .toFixed(1)
  );
  const resolvedCount = filtered.filter((t) => t.status === "Resolved" || t.status === "Verified").length;
  const onTimeCount = filtered.filter((t) => !t.sla.is_breached).length;

  const weights = [0.08, 0.11, 0.12, 0.14, 0.16, 0.18, 0.21];
  const dates = [
    "2026-11-28",
    "2026-11-29",
    "2026-11-30",
    "2026-12-01",
    "2026-12-02",
    "2026-12-03",
    "2026-12-04",
  ];

  return {
    sector_filter: sector,
    kpis: {
      total_tickets: filtered.length,
      open_tickets: filtered.length - resolvedCount,
      resolved_tickets: resolvedCount,
      duplicates_merged: filtered.reduce(
        (acc, t) => acc + Math.max(0, t.duplicate_cluster.merged_report_count - 1),
        0
      ),
      total_reports_received: filtered.reduce(
        (acc, t) => acc + t.duplicate_cluster.merged_report_count,
        0
      ),
      water_saved_liters: waterSaved,
      power_saved_kwh: powerSaved,
      active_waste_water_per_hour: filtered
        .filter((t) => t.status !== "Resolved" && t.status !== "Verified" && t.eco_impact.resource_type === "water")
        .reduce((acc, t) => acc + t.eco_impact.estimated_waste_per_hour, 0),
      active_waste_power_per_hour: filtered
        .filter((t) => t.status !== "Resolved" && t.status !== "Verified" && t.eco_impact.resource_type === "electricity")
        .reduce((acc, t) => acc + t.eco_impact.estimated_waste_per_hour, 0),
      official_dispatches_count: filtered.filter((t) => t.dispatch.email_dispatched).length,
      sla_on_time_percent: filtered.length
        ? Number(((onTimeCount / filtered.length) * 100).toFixed(1))
        : 100,
      avg_resolution_hours: 3.75,
    },
    sector_breakdown: [sectorStats("public"), sectorStats("private")],
    recurring_faults,
    department_scorecard: filtered.map((t) => ({
      authority: t.assigned_authority,
      service_sector: t.service_sector,
      total_tickets: 1,
      resolved_tickets: t.status === "Resolved" || t.status === "Verified" ? 1 : 0,
      sla_on_time_percent: t.sla.is_breached ? 0 : 100,
      avg_resolution_hours: t.resolved_at ? 3.5 : 0,
    })),
    hotspots: filtered.map((t) => ({
      ticket_id: t.ticket_id,
      title: t.title,
      venue_name: t.location.venue_name,
      service_sector: t.service_sector,
      category: t.category,
      priority: t.priority,
      priority_score: t.priority_score,
      status: t.status,
      lat: t.location.lat,
      lng: t.location.lng,
      merged_report_count: t.duplicate_cluster.merged_report_count,
    })),
    eco_timeline: dates.map((date, idx) => ({
      date,
      water_saved_liters: Number((waterSaved * weights[idx]).toFixed(1)),
      power_saved_kwh: Number((powerSaved * weights[idx]).toFixed(1)),
    })),
  };
}

export async function fetchTickets(params: {
  sector?: SectorFilter;
  status?: string;
  category?: string;
  priority?: string;
  search?: string;
  reporter_email?: string;
  mine?: boolean;
}): Promise<ApiResult<{ tickets: Ticket[]; total: number; sector: string }>> {
  const qs = new URLSearchParams();
  if (params.sector) qs.set("sector", params.sector);
  if (params.status && params.status !== "all") qs.set("status", params.status);
  if (params.category && params.category !== "all") qs.set("category", params.category);
  if (params.priority && params.priority !== "all") qs.set("priority", params.priority);
  if (params.search) qs.set("search", params.search);
  if (params.reporter_email) qs.set("reporter_email", params.reporter_email);
  if (params.mine) qs.set("mine", "true");

  try {
    const res = await fetch(`${API_BASE_URL}/api/tickets?${qs.toString()}`, {
      headers: authHeaders(),
      cache: "no-store",
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    return { data, isLive: true };
  } catch {
    let items = [...PREVIEW_TICKETS];
    if (params.sector && params.sector !== "all") {
      items = items.filter((t) => t.service_sector === params.sector);
    }
    if (params.status && params.status !== "all") {
      items = items.filter((t) => t.status === params.status);
    }
    if (params.category && params.category !== "all") {
      items = items.filter((t) => t.category === params.category);
    }
    if (params.priority && params.priority !== "all") {
      items = items.filter((t) => t.priority === params.priority);
    }
    if (params.reporter_email) {
      const targetEmail = params.reporter_email.toLowerCase();
      items = items.filter((t) => (t.reporter_email || "").toLowerCase() === targetEmail);
    }
    if (params.search) {
      const q = params.search.toLowerCase();
      items = items.filter(
        (t) =>
          t.ticket_id.toLowerCase().includes(q) ||
          t.title.toLowerCase().includes(q) ||
          t.location.venue_name.toLowerCase().includes(q)
      );
    }
    return {
      data: { tickets: items, total: items.length, sector: params.sector || "all" },
      isLive: false,
    };
  }
}

export async function fetchAnalytics(
  sector: SectorFilter = "all"
): Promise<ApiResult<AnalyticsResponse>> {
  try {
    const res = await fetch(`${API_BASE_URL}/api/analytics?sector=${sector}`, {
      cache: "no-store",
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return { data: await res.json(), isLive: true };
  } catch {
    return { data: computeOfflineAnalytics(sector), isLive: false };
  }
}

export async function fetchNotifications(
  unreadOnly = false
): Promise<ApiResult<NotificationListResponse>> {
  try {
    const res = await fetch(`${API_BASE_URL}/api/notifications?unread_only=${unreadOnly}`, {
      cache: "no-store",
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return { data: await res.json(), isLive: true };
  } catch {
    const list = unreadOnly
      ? PREVIEW_NOTIFICATIONS.filter((n) => !n.is_read)
      : PREVIEW_NOTIFICATIONS;
    return {
      data: {
        notifications: list,
        unread_count: PREVIEW_NOTIFICATIONS.filter((n) => !n.is_read).length,
      },
      isLive: false,
    };
  }
}

export async function markNotificationRead(id: string): Promise<void> {
  try {
    await fetch(`${API_BASE_URL}/api/notifications/${id}/read`, { method: "PATCH" });
  } catch {
    // Graceful no-op in offline preview
  }
}

export async function markAllNotificationsRead(): Promise<void> {
  try {
    await fetch(`${API_BASE_URL}/api/notifications/read-all`, { method: "POST" });
  } catch {
    // Graceful no-op in offline preview
  }
}

export async function resolvePlace(params: {
  query?: string;
  lat?: number;
  lng?: number;
  place_id?: string;
}): Promise<ApiResult<PlaceResolveResponse>> {
  const qs = new URLSearchParams();
  if (params.query) qs.set("query", params.query);
  if (params.lat !== undefined) qs.set("lat", String(params.lat));
  if (params.lng !== undefined) qs.set("lng", String(params.lng));
  if (params.place_id) qs.set("place_id", params.place_id);

  try {
    const res = await fetch(`${API_BASE_URL}/api/places/resolve?${qs.toString()}`, {
      cache: "no-store",
    });
    if (!res.ok) {
      throw new Error(`Failed to resolve place (${res.status})`);
    }
    return { data: await res.json(), isLive: true };
  } catch {
    // Offline fallback against preview venues when backend :8000 is unreachable
    const q = (params.query || "").toLowerCase();
    const matched =
      PREVIEW_TICKETS.find(
        (t) =>
          (params.place_id && t.location.place_id === params.place_id) ||
          (q &&
            (t.location.venue_name.toLowerCase().includes(q) ||
              q.includes(t.location.venue_name.toLowerCase().split(" ")[0]) ||
              t.title.toLowerCase().includes(q)))
      ) ||
      (params.lat !== undefined && params.lng !== undefined
        ? [...PREVIEW_TICKETS].sort(
            (a, b) =>
              Math.hypot(a.location.lat - params.lat!, a.location.lng - params.lng!) -
              Math.hypot(b.location.lat - params.lat!, b.location.lng - params.lng!)
          )[0]
        : PREVIEW_TICKETS[0]);

    return {
      data: {
        place_id: matched.location.place_id,
        venue_name: matched.location.venue_name,
        formatted_address: matched.location.formatted_address,
        primary_type: matched.venue_type,
        service_sector: matched.service_sector,
        venue_type: matched.venue_type,
        lat: matched.location.lat,
        lng: matched.location.lng,
        venue_contact: matched.venue_contact,
        assigned_authority: matched.assigned_authority,
        escalation_portal: matched.dispatch.escalation_portal,
        escalation_url: matched.dispatch.escalation_url,
        escalation_helpline: matched.dispatch.escalation_helpline || "1915",
        from_cache: false,
        candidates: [],
      },
      isLive: false,
    };
  }
}

const AUTH_TOKEN_KEY = "ecoresolve-auth-token";

export function getStoredAuthToken(): string | null {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(AUTH_TOKEN_KEY);
}

export function setStoredAuthToken(token: string | null): void {
  if (typeof window === "undefined") return;
  if (token) {
    window.localStorage.setItem(AUTH_TOKEN_KEY, token);
  } else {
    window.localStorage.removeItem(AUTH_TOKEN_KEY);
  }
}

function authHeaders(extra?: Record<string, string>): Record<string, string> {
  const token = getStoredAuthToken();
  return {
    ...(extra || {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

export async function loginUser(payload: LoginPayload): Promise<AuthSession> {
  const res = await apiRequest(`${API_BASE_URL}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || "Sign in failed. Please check your email.");
  }
  const session: AuthSession = await res.json();
  setStoredAuthToken(session.token);
  return session;
}

export async function fetchCurrentUser(): Promise<AuthSession | null> {
  const token = getStoredAuthToken();
  if (!token) return null;
  try {
    const res = await fetch(`${API_BASE_URL}/api/auth/me`, {
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
    });
    if (!res.ok) {
      if (res.status === 401) setStoredAuthToken(null);
      return null;
    }
    return await res.json();
  } catch {
    return null;
  }
}

export async function logoutUser(): Promise<void> {
  const token = getStoredAuthToken();
  setStoredAuthToken(null);
  if (!token) return;
  try {
    await fetch(`${API_BASE_URL}/api/auth/logout`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
    });
  } catch {
    // Graceful no-op offline
  }
}

export async function attachTicketPhoto(
  ticketId: string,
  file: File
): Promise<Ticket> {
  const form = new FormData();
  form.append("photo", file);
  const res = await apiRequest(`${API_BASE_URL}/api/tickets/${ticketId}/attach-photo`, {
    method: "POST",
    headers: authHeaders(),
    body: form,
  });
  if (!res.ok) throw new Error(`Photo upload failed (${res.status})`);
  return res.json();
}

export async function draftComplaintEmail(
  ticketId: string,
  payload?: { tone?: "formal" | "urgent" | "follow_up"; custom_note?: string; attach_photo?: boolean }
): Promise<EmailDraftResponse> {
  const res = await apiRequest(`${API_BASE_URL}/api/tickets/${ticketId}/draft-email`, {
    method: "POST",
    headers: authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify(payload || { tone: "formal", attach_photo: true }),
  });
  if (!res.ok) throw new Error(`Could not write email draft (${res.status})`);
  return res.json();
}

export async function submitIssue(
  payload: FormData | Record<string, unknown>
): Promise<IssueCreateResponse> {
  const isForm = typeof FormData !== "undefined" && payload instanceof FormData;
  const res = await apiRequest(`${API_BASE_URL}/api/issues`, {
    method: "POST",
    headers: isForm ? authHeaders() : authHeaders({ "Content-Type": "application/json" }),
    body: isForm ? payload : JSON.stringify(payload),
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(errText || `Issue submission failed (${res.status})`);
  }
  return res.json();
}

export async function fetchTicketDetail(
  ticketId: string
): Promise<ApiResult<TicketDetailResponse>> {
  try {
    const res = await fetch(`${API_BASE_URL}/api/tickets/${ticketId}`, { cache: "no-store" });
    if (!res.ok) {
      throw new Error(`Ticket ${ticketId} not found`);
    }
    return { data: await res.json(), isLive: true };
  } catch (err) {
    const fallback = PREVIEW_TICKETS.find((t) => t.ticket_id === ticketId);
    if (!fallback) {
      throw err instanceof Error ? err : new Error(`Ticket ${ticketId} not found`);
    }
    const seededTimeline =
      fallback.timeline.length > 0
        ? fallback.timeline
        : [
            {
              stage: "Reported",
              timestamp: fallback.created_at,
              actor: "EcoResolve Zero-Form AI Triage",
              note: `Classified as ${fallback.service_sector.toUpperCase()} / ${fallback.category}.`,
            },
            {
              stage: "Contact Resolved",
              timestamp: fallback.created_at,
              actor: "Google Maps Places & Directory Resolver",
              note: `Resolved ${fallback.venue_contact.official_email} (${fallback.venue_contact.official_phone}).`,
            },
            ...(fallback.dispatch.email_dispatched
              ? [
                  {
                    stage: "Dispatched",
                    timestamp: fallback.dispatch.dispatch_timestamp || fallback.updated_at,
                    actor: "EcoResolve Auto-Dispatcher",
                    note: `Formal notice logged to ${fallback.venue_contact.official_email}.`,
                  },
                ]
              : []),
            ...(fallback.status === "Escalated"
              ? [
                  {
                    stage: "Escalated",
                    timestamp: fallback.updated_at,
                    actor: "EcoResolve Deadline Monitor",
                    note: `Fix deadline missed. Sent to Higher Authority: ${fallback.dispatch.escalation_portal}.`,
                  },
                ]
              : []),
            ...(fallback.resolved_at
              ? [
                  {
                    stage: "Resolved",
                    timestamp: fallback.resolved_at,
                    actor: fallback.assigned_authority,
                    note: `Fault fixed. Saved ${fallback.eco_impact.total_saved_estimate} ${fallback.eco_impact.unit}.`,
                  },
                ]
              : []),
          ];

    return {
      data: {
        ticket: { ...fallback, timeline: seededTimeline },
        dispatches: fallback.dispatch.email_dispatched
          ? [
              {
                dispatch_id: `DSP-${fallback.ticket_id}-1`,
                ticket_id: fallback.ticket_id,
                channel: "email",
                delivery_status: "logged_offline",
                recipient_email: fallback.venue_contact.official_email,
                recipient_phone: fallback.venue_contact.official_phone,
                subject: `[EcoResolve #${fallback.ticket_id}] ${fallback.priority} ${fallback.category} Complaint — ${fallback.location.venue_name}`,
                body_text: fallback.description,
                mailto_link: `mailto:${fallback.venue_contact.official_email || ""}?subject=${encodeURIComponent(
                  `[EcoResolve #${fallback.ticket_id}] ${fallback.title}`
                )}`,
                tel_link: fallback.venue_contact.official_phone
                  ? `tel:${fallback.venue_contact.official_phone.replace(/[^+\d]/g, "")}`
                  : null,
                escalation_portal: fallback.dispatch.escalation_portal,
                escalation_url: fallback.dispatch.escalation_url,
                escalation_helpline: fallback.dispatch.escalation_helpline || "1915",
                timestamp: fallback.dispatch.dispatch_timestamp || fallback.updated_at,
              },
            ]
          : [],
        reports: [
          {
            report_id: `RPT-${fallback.ticket_id}-1`,
            reporter_name: "Primary Reporter",
            description: fallback.description,
            created_at: fallback.created_at,
          },
        ],
      },
      isLive: false,
    };
  }
}

export async function dispatchTicket(
  ticketId: string,
  payload: {
    channel: "email" | "whatsapp" | "call" | "escalate" | "all";
    custom_message?: string;
    custom_subject?: string;
    custom_body?: string;
    recipient_email?: string;
    recipient_phone?: string;
    attach_photo?: boolean;
    attach_pdf?: boolean;
    sender_email?: string;
    sender_name?: string;
  }
): Promise<DispatchRecord> {
  const res = await apiRequest(`${API_BASE_URL}/api/tickets/${ticketId}/dispatch`, {
    method: "POST",
    headers: authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: `Dispatch failed (${res.status})` }));
    throw new Error(err.detail || `Dispatch failed (${res.status})`);
  }
  return res.json();
}

export async function updateTicketStatus(
  ticketId: string,
  payload: FormData | { status: TicketStatus; note?: string; actor?: string; proof_photo_url?: string }
): Promise<Ticket> {
  const isForm = typeof FormData !== "undefined" && payload instanceof FormData;
  const res = await apiRequest(`${API_BASE_URL}/api/tickets/${ticketId}/status`, {
    method: "PATCH",
    headers: isForm ? authHeaders() : authHeaders({ "Content-Type": "application/json" }),
    body: isForm ? payload : JSON.stringify(payload),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: `Status update failed (${res.status})` }));
    throw new Error(err.detail || `Status update failed (${res.status})`);
  }
  return res.json();
}

export interface ClaimVenuePayload {
  place_id?: string;
  venue_name: string;
  venue_type: string;
  formatted_address?: string;
  owner_name: string;
  owner_email: string;
  owner_phone?: string;
  private_window_hours?: number;
}

export interface ClaimedVenueEntry {
  place_id: string;
  venue_name: string;
  venue_type: string;
  formatted_address: string;
  owner_name: string;
  owner_email: string;
  owner_phone: string;
  private_window_hours: number;
  verified_badge: boolean;
  claimed_at: string;
  open_private_tickets: number;
  resolved_before_escalation: number;
  shield_tickets: Ticket[];
}

export interface VenueShieldResponse {
  claimed_venues: ClaimedVenueEntry[];
  unclaimed_private_tickets: Ticket[];
  total_protected_venues: number;
  total_prevented_escalations: number;
}

export async function fetchVenueShield(): Promise<{
  data: VenueShieldResponse;
  isLive: boolean;
}> {
  try {
    const res = await fetch(`${API_BASE_URL}/api/venues/shield`, {
      cache: "no-store",
    });
    if (!res.ok) throw new Error("Backend unavailable");
    return { data: await res.json(), isLive: true };
  } catch {
    const privateTickets = PREVIEW_TICKETS.filter((t) => t.service_sector === "private");
    return {
      data: {
        claimed_venues: [],
        unclaimed_private_tickets: privateTickets,
        total_protected_venues: 0,
        total_prevented_escalations: 0,
      },
      isLive: false,
    };
  }
}

export async function claimVenue(
  payload: ClaimVenuePayload
): Promise<ClaimedVenueEntry> {
  const res = await apiRequest(`${API_BASE_URL}/api/venues/claim`, {
    method: "POST",
    headers: authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: "Failed to claim venue" }));
    throw new Error(err.detail || `Failed to claim venue (${res.status})`);
  }
  return res.json();
}

export function getNaacAuditPdfUrl(sector: SectorFilter = "all"): string {
  return `${API_BASE_URL}/api/reports/naac-green-audit.pdf?sector=${encodeURIComponent(sector)}`;
}

export async function downloadNaacAuditPdf(sector: SectorFilter = "all"): Promise<void> {
  const res = await fetch(getNaacAuditPdfUrl(sector), { cache: "no-store" });
  if (!res.ok) {
    throw new Error(`Could not generate NAAC Green Audit PDF (${res.status})`);
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `ecoresolve-naac-green-audit-${new Date().toISOString().slice(0, 10)}.pdf`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export interface PgDirectoryEntry {
  id: string;
  pg_name: string;
  address: string;
  area: string;
  owner_name: string;
  primary_phone: string | null;
  additional_phones: PhoneEntry[];
  owner_email: string | null;
  website_or_blog_url: string | null;
  google_maps_url: string | null;
  verified_by_owner: boolean;
  created_by?: string | null;
  created_at: string;
}

export interface PgCreatePayload {
  pg_name: string;
  address: string;
  area?: string;
  owner_name?: string;
  primary_phone?: string;
  additional_phones?: PhoneEntry[];
  owner_email?: string;
  website_or_blog_url?: string;
  google_maps_url?: string;
  verified_by_owner?: boolean;
}

export interface ExtractContactResponse {
  url: string;
  pg_name_hint?: string | null;
  emails: string[];
  phones: PhoneEntry[];
  whatsapp_links: string[];
  address_hint?: string | null;
  source_status: string;
}

const PREVIEW_PGS: PgDirectoryEntry[] = [
  {
    id: "PG-CH-001",
    pg_name: "Aadhya Elite PG",
    address: "18 Rajiv Gandhi Salai (OMR), Sholinganallur, Chennai, Tamil Nadu 600119",
    area: "Sholinganallur",
    owner_name: "Ramesh Babu",
    primary_phone: "+91 74060 63344",
    additional_phones: [
      { label: "Hostel Warden", number: "+91 98401 22110" },
      { label: "Reception Desk", number: "+91 44 2450 1122" },
    ],
    owner_email: "warden@aadhyaelitepg-demo.in",
    website_or_blog_url: "https://aadhyaelitepg.blogspot.com",
    google_maps_url: "https://maps.google.com/?q=Aadhya+Elite+PG+Sholinganallur+Chennai",
    verified_by_owner: false,
    created_at: "2026-12-05T09:00:00+05:30",
  },
  {
    id: "PG-CH-002",
    pg_name: "Sunrise Men's PG & Hostel",
    address: "14 Anna Salai, Guindy, Chennai, Tamil Nadu 600032",
    area: "Guindy",
    owner_name: "Karthik Sundaram",
    primary_phone: "+91 44 2234 5678",
    additional_phones: [
      { label: "Owner Mobile", number: "+91 98400 34567" },
      { label: "Night Supervisor", number: "+91 98400 99812" },
    ],
    owner_email: "support@sunrisepg-demo.in",
    website_or_blog_url: "https://sunrisepg-demo.in",
    google_maps_url: "https://maps.google.com/?q=Sunrise+Mens+PG+Guindy+Chennai",
    verified_by_owner: true,
    created_at: "2026-12-05T09:00:00+05:30",
  },
];

export async function fetchPgs(q?: string): Promise<ApiResult<{ pgs: PgDirectoryEntry[]; total: number }>> {
  const qs = new URLSearchParams();
  if (q && q.trim()) qs.set("q", q.trim());
  try {
    const res = await fetch(`${API_BASE_URL}/api/pgs?${qs.toString()}`, { cache: "no-store" });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return { data: await res.json(), isLive: true };
  } catch {
    const low = (q || "").trim().toLowerCase();
    const list = low
      ? PREVIEW_PGS.filter(
          (p) =>
            p.pg_name.toLowerCase().includes(low) ||
            p.address.toLowerCase().includes(low) ||
            p.area.toLowerCase().includes(low)
        )
      : PREVIEW_PGS;
    return { data: { pgs: list, total: list.length }, isLive: false };
  }
}

export async function createPg(payload: PgCreatePayload): Promise<PgDirectoryEntry> {
  const res = await apiRequest(`${API_BASE_URL}/api/pgs`, {
    method: "POST",
    headers: authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: "Could not save PG entry" }));
    throw new Error(err.detail || `Could not save PG entry (${res.status})`);
  }
  return res.json();
}

export async function extractPgContacts(url: string): Promise<ExtractContactResponse> {
  const res = await apiRequest(`${API_BASE_URL}/api/pgs/extract-contact`, {
    method: "POST",
    headers: authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify({ url }),
  });
  if (!res.ok) {
    throw new Error(`Could not scan link (${res.status})`);
  }
  return res.json();
}

export function getEvidencePackPdfUrl(ticketId: string): string {
  return `${API_BASE_URL}/api/tickets/${encodeURIComponent(ticketId)}/evidence-pack.pdf`;
}

export async function downloadEvidencePackPdf(ticketId: string): Promise<void> {
  const res = await fetch(getEvidencePackPdfUrl(ticketId), { cache: "no-store" });
  if (!res.ok) {
    throw new Error(`Could not generate Evidence Pack PDF (${res.status})`);
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${ticketId.toLowerCase()}-evidence-pack.pdf`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export async function syncSupabaseProfile(payload: {
  id?: string;
  email: string;
  full_name?: string;
  role?: string;
  phone?: string;
}): Promise<void> {
  try {
    await fetch(`${API_BASE_URL}/api/auth/profile`, {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify(payload),
    });
  } catch {
    // Non-blocking sync if backend is offline
  }
}
