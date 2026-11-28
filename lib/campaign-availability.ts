export const CAMPAIGN_OPERATIONAL_TIME_ZONE = 'America/Fortaleza';

type CampaignDateWindow = {
  startsAt?: string | null;
  endsAt?: string | null;
};

type CampaignAvailability = CampaignDateWindow & {
  status: string;
};

export type CampaignDateWindowState = 'available' | 'before_start' | 'after_end' | 'invalid';

const DATE_ONLY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const ISO_DATE_TIME_PATTERN = /^(\d{4}-\d{2}-\d{2})T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/;

export function isCampaignDateOnly(value: unknown): value is string {
  if (typeof value !== 'string' || !DATE_ONLY_PATTERN.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

function getStoredCalendarDate(value: string | null | undefined): string | undefined | null {
  if (value === undefined || value === null) return undefined;
  if (isCampaignDateOnly(value)) return value;

  const timestamp = ISO_DATE_TIME_PATTERN.exec(value);
  if (!timestamp || !isCampaignDateOnly(timestamp[1]) || !Number.isFinite(Date.parse(value))) return null;

  // Campaign dates are calendar days. MySQL serializes their midnight value as ISO;
  // retain the serialized calendar date instead of shifting it through local time.
  return timestamp[1];
}

export function formatCampaignDateForDisplay(value: string | null | undefined): string | undefined {
  const calendarDate = getStoredCalendarDate(value);
  if (!calendarDate) return undefined;

  return new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'UTC',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(new Date(`${calendarDate}T00:00:00.000Z`));
}

export function getCampaignDateWindowState(
  campaign: CampaignDateWindow,
  now: Date = new Date()
): CampaignDateWindowState {
  const startsAt = getStoredCalendarDate(campaign.startsAt);
  const endsAt = getStoredCalendarDate(campaign.endsAt);
  if (startsAt === null || endsAt === null) return 'invalid';

  const dateParts = new Intl.DateTimeFormat('en-CA', {
    timeZone: CAMPAIGN_OPERATIONAL_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const currentDate = `${dateParts.find((part) => part.type === 'year')?.value}-${dateParts.find((part) => part.type === 'month')?.value}-${dateParts.find((part) => part.type === 'day')?.value}`;

  if (startsAt && currentDate < startsAt) return 'before_start';
  if (endsAt && currentDate > endsAt) return 'after_end';
  return 'available';
}

export function isCampaignPubliclyAvailable(
  campaign: CampaignAvailability,
  now: Date = new Date()
): boolean {
  return campaign.status === 'active' && getCampaignDateWindowState(campaign, now) === 'available';
}
