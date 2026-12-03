"use client";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { useKeyUi } from "@/lib/ai/keyUiStore";
import { companyById } from "@/lib/ai/keyProviders";

export function PictureQuestion() {
  const asking = useKeyUi((s) => s.asking);
  const answerPictures = useKeyUi((s) => s.answerPictures);

  if (!asking) return null;

  const name = companyById(asking)?.name ?? "the coach";

  return (
    <Modal open onClose={() => answerPictures(false)} title={`Send pictures to ${name}?`} width="max-w-md">
      <div data-ai-picture-question className="space-y-4 p-5">
        <p className="text-sm text-label-2">
          The coach wants to look at pictures: stills from your video, or the Insights screenshots you pick.
        </p>
        <p className="text-sm text-label-2">
          They go from this browser to {name} with your key, and {name} bills you for it. If you say yes you are not asked again for this key. You can change that in the AI key window.
        </p>
        <div className="flex items-center justify-end gap-3 pt-2">
          <Button type="button" variant="ghost" size="md" onClick={() => answerPictures(false)} data-ai-pictures-no>
            Not now
          </Button>
          <Button type="button" variant="primary" size="md" onClick={() => answerPictures(true)} data-ai-pictures-yes>
            Send pictures
          </Button>
        </div>
      </div>
    </Modal>
  );
}
