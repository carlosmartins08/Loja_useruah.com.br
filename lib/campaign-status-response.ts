import type { AccessActor } from '@/lib/access-control';
import type { CampaignRecord } from '@/lib/campaign-store';
import { projectCampaignForActor } from '@/lib/campaign-access';

export function campaignStatusSuccessPayload(campaign: CampaignRecord, actor: AccessActor | null) {
  return { ok: true, campaign: projectCampaignForActor(campaign, actor) };
}
