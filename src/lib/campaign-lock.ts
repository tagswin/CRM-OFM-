import { randomUUID } from "crypto";
import { prisma } from "./db";

export async function claimCampaign(id: string) {
  const token = randomUUID();
  const cutoff = new Date(Date.now() - 2 * 60 * 1000);
  const result = await prisma.campaign.updateMany({
    where: { id, OR: [{ processingStartedAt: null }, { processingStartedAt: { lt: cutoff } }] },
    data: { processingStartedAt: new Date(), processingToken: token },
  });
  return result.count === 1 ? token : null;
}

export async function releaseCampaign(id: string, token: string) {
  await prisma.campaign.updateMany({
    where: { id, processingToken: token },
    data: { processingStartedAt: null, processingToken: null },
  });
}
