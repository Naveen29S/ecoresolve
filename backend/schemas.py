"""Pydantic v2 contracts for EcoResolve API requests, responses, and AI outputs."""

from __future__ import annotations

from typing import Any, Dict, List, Literal, Optional
from pydantic import BaseModel, Field

ServiceSector = Literal["public", "private"]
PriorityLevel = Literal["Critical", "Urgent", "High", "Medium", "Low"]
TicketStatus = Literal[
    "Reported",
    "Contact Resolved",
    "Dispatched",
    "Assigned",
    "In Progress",
    "Resolved",
    "Verified",
    "Escalated",
]
ResourceType = Literal["water", "electricity", "none"]


class TicketLocation(BaseModel):
    place_id: str
    venue_name: str
    formatted_address: str
    lat: float
    lng: float


class PhoneEntry(BaseModel):
    label: str = "Primary"
    number: str


class VenueContact(BaseModel):
    official_phone: Optional[str] = None
    additional_phones: List[PhoneEntry] = Field(default_factory=list)
    official_email: Optional[str] = None
    website_uri: Optional[str] = None
    contact_source: str = "official_directory"
    secondary_emails: List[str] = Field(default_factory=list)
    ward_name: Optional[str] = None


class DispatchInfo(BaseModel):
    email_dispatched: bool = False
    dispatch_timestamp: Optional[str] = None
    escalation_portal: str
    escalation_url: str
    escalation_helpline: Optional[str] = None
    mailto_link: Optional[str] = None
    tel_link: Optional[str] = None
    dispatch_count: int = 0


class DuplicateCluster(BaseModel):
    is_merged: bool = False
    merged_report_count: int = 1
    master_ticket_id: str


class EcoImpact(BaseModel):
    resource_type: ResourceType = "none"
    estimated_waste_per_hour: float = 0.0
    unit: str = "none"
    total_saved_estimate: float = 0.0


class SlaInfo(BaseModel):
    deadline_iso: str
    is_breached: bool = False
    escalation_level: int = 0


class TimelineEvent(BaseModel):
    stage: str
    timestamp: str
    actor: str
    note: str


class BoundingBoxDetection(BaseModel):
    box_2d: List[int] = Field(
        default_factory=list,
        description="Normalized 2D bounding box [ymin, xmin, ymax, xmax] in 0-1000 scale.",
    )
    label: str
    confidence: float = 0.9


class AITriageResult(BaseModel):
    service_sector: ServiceSector
    venue_type: str
    category: str
    title: str
    summary: str
    priority: PriorityLevel
    priority_score: int = Field(ge=0, le=100)
    safety_risk: str = "Moderate"
    assigned_authority: str
    resource_type: ResourceType = "none"
    estimated_waste_per_hour: float = 0.0
    eco_unit: str = "none"
    voice_transcript: Optional[str] = None
    bounding_boxes: List[BoundingBoxDetection] = Field(default_factory=list)
    confidence: float = Field(default=0.88, ge=0.0, le=1.0)
    triage_mode: str = "heuristic_fallback"


class TicketResponse(BaseModel):
    ticket_id: str
    service_sector: ServiceSector
    venue_type: str
    title: str
    description: str
    category: str
    assigned_authority: str
    priority: PriorityLevel
    priority_score: int
    status: TicketStatus
    location: TicketLocation
    venue_contact: VenueContact
    dispatch: DispatchInfo
    duplicate_cluster: DuplicateCluster
    eco_impact: EcoImpact
    sla: SlaInfo
    photo_url: Optional[str] = None
    proof_photo_url: Optional[str] = None
    voice_transcript: Optional[str] = None
    reporter_email: Optional[str] = None
    ai_analysis: Optional[Dict[str, Any]] = None
    timeline: List[TimelineEvent] = Field(default_factory=list)
    created_at: str
    updated_at: str
    resolved_at: Optional[str] = None


class PlaceCandidate(BaseModel):
    place_id: str
    venue_name: str
    formatted_address: str
    primary_type: str
    service_sector: ServiceSector
    venue_type: str
    lat: float
    lng: float
    official_phone: Optional[str] = None
    official_email: Optional[str] = None
    website_uri: Optional[str] = None


class PlaceResolveResponse(BaseModel):
    place_id: str
    venue_name: str
    formatted_address: str
    primary_type: str
    service_sector: ServiceSector
    venue_type: str
    lat: float
    lng: float
    venue_contact: VenueContact
    assigned_authority: str
    escalation_portal: str
    escalation_url: str
    escalation_helpline: str
    from_cache: bool = False
    maps_api_active: bool = False
    maps_error: Optional[str] = None
    candidates: List[PlaceCandidate] = Field(default_factory=list)


class GeolocateResponse(BaseModel):
    lat: float
    lng: float
    accuracy_meters: Optional[float] = None
    source: str
    city: Optional[str] = None


class DispatchLinks(BaseModel):
    mailto_link: str
    tel_link: Optional[str] = None
    whatsapp_link: Optional[str] = None
    evidence_pack_pdf_url: Optional[str] = None
    escalation_portal: str
    escalation_url: str
    escalation_helpline: str


class IssueCreatePayload(BaseModel):
    description: str = ""
    query: Optional[str] = None
    place_id: Optional[str] = None
    venue_name: Optional[str] = None
    formatted_address: Optional[str] = None
    lat: Optional[float] = None
    lng: Optional[float] = None
    service_sector: Optional[ServiceSector] = None
    category: Optional[str] = None
    reporter_name: str = "Anonymous Reporter"
    reporter_email: Optional[str] = None
    voice_transcript: Optional[str] = None
    photo_url: Optional[str] = None
    photo_base64: Optional[str] = None
    auto_dispatch: bool = True


class IssueCreateResponse(BaseModel):
    ticket: TicketResponse
    is_duplicate_merged: bool
    merge_reason: Optional[str] = None
    ai_triage: AITriageResult
    dispatch_links: DispatchLinks


class DispatchActionRequest(BaseModel):
    channel: Literal["email", "whatsapp", "call", "escalate", "all"] = "email"
    custom_message: Optional[str] = None
    custom_subject: Optional[str] = None
    custom_body: Optional[str] = None
    recipient_email: Optional[str] = None
    recipient_phone: Optional[str] = None
    attach_photo: bool = True
    attach_pdf: bool = True
    sender_email: Optional[str] = None
    sender_name: Optional[str] = None


class DispatchRecordResponse(BaseModel):
    dispatch_id: str
    ticket_id: str
    channel: str
    delivery_status: str
    recipient_email: Optional[str] = None
    recipient_phone: Optional[str] = None
    sender_email: Optional[str] = None
    attachment_name: Optional[str] = None
    has_attachment: bool = False
    subject: str
    body_text: str
    mailto_link: str
    tel_link: Optional[str] = None
    whatsapp_link: Optional[str] = None
    evidence_pack_pdf_url: Optional[str] = None
    escalation_portal: str
    escalation_url: str
    escalation_helpline: str
    timestamp: str


class LoginRequest(BaseModel):
    email: str
    name: str = ""
    role: str = "Citizen"
    smtp_host: Optional[str] = None
    smtp_port: Optional[int] = None
    smtp_password: Optional[str] = None
    smtp_use_tls: bool = True


class AuthSessionResponse(BaseModel):
    token: str
    email: str
    name: str
    role: str
    smtp_host: Optional[str] = None
    smtp_port: int = 587
    has_smtp_credentials: bool = False
    created_at: str


class EmailDraftRequest(BaseModel):
    tone: Literal["formal", "urgent", "follow_up"] = "formal"
    custom_note: Optional[str] = None
    attach_photo: bool = True


class EmailDraftResponse(BaseModel):
    ticket_id: str
    subject: str
    body_text: str
    recipient_email: Optional[str] = None
    sender_email: Optional[str] = None
    sender_name: Optional[str] = None
    attachment_name: Optional[str] = None
    attachment_url: Optional[str] = None
    has_attachment: bool = False
    draft_mode: str = "ai_template"
    mailto_link: str


class TicketListResponse(BaseModel):
    tickets: List[TicketResponse]
    total: int
    sector: str


class TicketDetailResponse(BaseModel):
    ticket: TicketResponse
    dispatches: List[DispatchRecordResponse] = Field(default_factory=list)
    reports: List[Dict[str, Any]] = Field(default_factory=list)


class TicketStatusUpdateRequest(BaseModel):
    status: TicketStatus
    note: Optional[str] = None
    actor: str = "Maintenance Operations"
    proof_photo_url: Optional[str] = None


class AnalyticsKpis(BaseModel):
    total_tickets: int
    open_tickets: int
    resolved_tickets: int
    duplicates_merged: int
    total_reports_received: int
    water_saved_liters: float
    power_saved_kwh: float
    active_waste_water_per_hour: float
    active_waste_power_per_hour: float
    official_dispatches_count: int
    sla_on_time_percent: float
    avg_resolution_hours: float


class SectorMetrics(BaseModel):
    sector: ServiceSector
    total_tickets: int
    open_tickets: int
    resolved_tickets: int
    sla_on_time_percent: float
    avg_resolution_hours: float
    water_saved_liters: float
    power_saved_kwh: float


class RecurringFaultItem(BaseModel):
    category: str
    count: int
    public_count: int
    private_count: int
    avg_priority_score: float


class DepartmentScorecardItem(BaseModel):
    authority: str
    service_sector: ServiceSector
    total_tickets: int
    resolved_tickets: int
    sla_on_time_percent: float
    avg_resolution_hours: float


class HotspotPin(BaseModel):
    ticket_id: str
    title: str
    venue_name: str
    service_sector: ServiceSector
    category: str
    priority: PriorityLevel
    priority_score: int
    status: TicketStatus
    lat: float
    lng: float
    merged_report_count: int


class EcoTimelinePoint(BaseModel):
    date: str
    water_saved_liters: float
    power_saved_kwh: float


class AnalyticsResponse(BaseModel):
    sector_filter: str
    kpis: AnalyticsKpis
    sector_breakdown: List[SectorMetrics]
    recurring_faults: List[RecurringFaultItem]
    department_scorecard: List[DepartmentScorecardItem]
    hotspots: List[HotspotPin]
    eco_timeline: List[EcoTimelinePoint]


class NotificationItem(BaseModel):
    id: str
    ticket_id: str
    service_sector: ServiceSector
    type: str
    title: str
    message: str
    is_read: bool
    created_at: str


class NotificationListResponse(BaseModel):
    notifications: List[NotificationItem]
    unread_count: int


class ClaimVenueRequest(BaseModel):
    place_id: str = ""
    venue_name: str
    venue_type: str = "private_commercial"
    formatted_address: str = ""
    owner_name: str
    owner_email: str
    owner_phone: str = ""
    private_window_hours: int = 12


class ClaimedVenueInfo(BaseModel):
    place_id: str
    venue_name: str
    venue_type: str
    formatted_address: str = ""
    owner_name: str
    owner_email: str
    owner_phone: str = ""
    private_window_hours: int = 12
    verified_badge: bool = True
    claimed_at: str
    open_private_tickets: int = 0
    resolved_before_escalation: int = 0
    shield_tickets: List[TicketResponse] = Field(default_factory=list)


class VenueShieldResponse(BaseModel):
    claimed_venues: List[ClaimedVenueInfo] = Field(default_factory=list)
    unclaimed_private_tickets: List[TicketResponse] = Field(default_factory=list)
    total_protected_venues: int = 0
    total_prevented_escalations: int = 0


class UserProfileResponse(BaseModel):
    id: str
    email: str
    full_name: str = ""
    role: str = "Citizen / Student"
    phone: str = ""
    created_at: str


class PgDirectoryCreateRequest(BaseModel):
    pg_name: str
    address: str
    area: Optional[str] = ""
    owner_name: Optional[str] = ""
    primary_phone: Optional[str] = ""
    additional_phones: List[PhoneEntry] = Field(default_factory=list)
    owner_email: Optional[str] = None
    website_or_blog_url: Optional[str] = None
    google_maps_url: Optional[str] = None
    verified_by_owner: bool = False


class PgDirectoryEntry(BaseModel):
    id: str
    pg_name: str
    address: str
    area: str = ""
    owner_name: str = ""
    primary_phone: Optional[str] = None
    additional_phones: List[PhoneEntry] = Field(default_factory=list)
    owner_email: Optional[str] = None
    website_or_blog_url: Optional[str] = None
    google_maps_url: Optional[str] = None
    verified_by_owner: bool = False
    created_by: Optional[str] = None
    created_at: str


class PgListResponse(BaseModel):
    pgs: List[PgDirectoryEntry] = Field(default_factory=list)
    total: int = 0


class ExtractContactRequest(BaseModel):
    url: str


class ExtractContactResponse(BaseModel):
    url: str
    pg_name_hint: Optional[str] = None
    emails: List[str] = Field(default_factory=list)
    phones: List[PhoneEntry] = Field(default_factory=list)
    whatsapp_links: List[str] = Field(default_factory=list)
    address_hint: Optional[str] = None
    source_status: str = "scanned"
