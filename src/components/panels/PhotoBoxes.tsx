"use client";
import { useEffect, useMemo } from "react";
import { Button } from "@/components/ui/Button";
import { useRecap } from "@/lib/recap/recapStore";
import { MAX_PHOTOS } from "@/lib/recap/photos";

function Thumb({ blob, name }: { blob: Blob; name: string }) {
  const url = useMemo(() => URL.createObjectURL(blob), [blob]);
  useEffect(() => () => URL.revokeObjectURL(url), [url]);
  return (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={url} alt={name} className="h-[48px] w-[48px] shrink-0 rounded-[8px] object-cover" />
    </>
  );
}

export function OpeningPhotos() {
  const photos = useRecap((s) => s.photos);
  const photoError = useRecap((s) => s.photoError);
  const loadPhotos = useRecap((s) => s.loadPhotos);
  const addPhotos = useRecap((s) => s.addPhotos);
  const removePhoto = useRecap((s) => s.removePhoto);

  useEffect(() => {
    void loadPhotos();
  }, [loadPhotos]);

  return (
    <div className="space-y-1.5" data-recap-photos>
      <p className="text-[15px] font-semibold text-white">Photos after the venue shot</p>
      {photos.map((photo, i) => (
        <div key={photo.name} className="flex items-center gap-2" data-recap-photo>
          <Thumb blob={photo.blob} name={photo.name} />
          <span className="min-w-0 flex-1 truncate text-[14px] text-white">{photo.name}</span>
          <Button variant="outline" size="bar" data-recap-photo-remove onClick={() => void removePhoto(i)}>
            Remove
          </Button>
        </div>
      ))}
      {photos.length < MAX_PHOTOS && (
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          multiple
          data-recap-photo-file
          aria-label="Add photos"
          className="w-full text-[14px] text-label-2"
          onChange={(e) => {
            const files = Array.from(e.target.files ?? []);
            e.target.value = "";
            if (files.length) void addPhotos(files);
          }}
        />
      )}
      <p className="text-[14px] text-label-2">Each shows for 2 seconds with a slow move. Up to 3.</p>
      {photoError && <p className="rf-read-note rf-error">{photoError}</p>}
    </div>
  );
}

export function EndPhoto() {
  const endPhoto = useRecap((s) => s.endPhoto);
  const loadPhotos = useRecap((s) => s.loadPhotos);
  const setEndPhoto = useRecap((s) => s.setEndPhoto);

  useEffect(() => {
    void loadPhotos();
  }, [loadPhotos]);

  return (
    <div className="space-y-1.5" data-recap-endphoto>
      <p className="text-[14px] text-white">Photo behind the end card (optional)</p>
      {endPhoto ? (
        <div className="flex items-center gap-2" data-recap-photo>
          <Thumb blob={endPhoto.blob} name={endPhoto.name} />
          <span className="min-w-0 flex-1 truncate text-[14px] text-white">{endPhoto.name}</span>
          <Button variant="outline" size="bar" data-recap-endphoto-remove onClick={() => void setEndPhoto(null)}>
            Remove
          </Button>
        </div>
      ) : (
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          data-recap-endphoto-file
          aria-label="Add end card photo"
          className="w-full text-[14px] text-label-2"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            void setEndPhoto(file ?? null);
          }}
        />
      )}
    </div>
  );
}
