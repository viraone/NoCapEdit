import { loadKey, allowPictures } from "@/lib/ai/userKey";
import { useKeyUi } from "@/lib/ai/keyUiStore";
import { askCompany } from "@/lib/ai/keyCalls";
import { companyById, type CompanyId } from "@/lib/ai/keyProviders";
import { buildCoachAsk, nameClips } from "./coachAsk";
import type { PlanInput } from "./plan";

export interface CoachAnswer {
  text: string;
  company: string;
  pictures: number;
}

export interface CoachDeps {
  loadKey: typeof loadKey;
  allowPictures: typeof allowPictures;
  askPictures: (company: CompanyId) => Promise<boolean>;
  askCompany: typeof askCompany;
}

const defaultDeps: CoachDeps = {
  loadKey,
  allowPictures,
  askPictures: (c) => useKeyUi.getState().askPictures(c),
  askCompany,
};

export async function askTheCoach(input: PlanInput, deps?: CoachDeps): Promise<CoachAnswer> {
  const d = deps ?? defaultDeps;

  // Step 1: load key
  const saved = d.loadKey();
  if (!saved) throw new Error("Add your AI key first.");

  // Step 2: determine withPictures
  const company = companyById(saved.company);
  if (!company) throw new Error("Add your AI key first.");

  let withPictures = false;
  if (company.pictures) {
    withPictures = saved.pictures || (await d.askPictures(saved.company));
    if (withPictures && !saved.pictures) {
      d.allowPictures(saved.company);
    }
  }

  // Step 3: re-check key hasn't changed
  const now = d.loadKey();
  if (!now || now.company !== saved.company) {
    throw new Error("Your AI key changed. Press the button again.");
  }

  // Step 4: build ask and send
  const { ask, labels, sent } = buildCoachAsk(input, withPictures);
  const reply = await d.askCompany(now, ask, 90000);

  // Step 5: check reply
  if (!reply.trim()) {
    throw new Error("The coach sent back nothing. Try again.");
  }

  // Step 6: return answer with real names
  return {
    text: nameClips(reply.trim(), labels, input.names),
    company: company.name,
    pictures: sent,
  };
}
