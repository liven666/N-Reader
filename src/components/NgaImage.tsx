import React, { forwardRef, useMemo, useState } from "react";
import { getNgaImageCandidates } from "../utils/ngaImage";

type NgaImageProps = React.ImgHTMLAttributes<HTMLImageElement>;

const NgaImage = forwardRef<HTMLImageElement, NgaImageProps>(function NgaImage(
  { src, onError, ...props },
  ref,
) {
  const candidates = useMemo(() => getNgaImageCandidates(src), [src]);
  const candidatesKey = candidates.join("\n");
  const [selection, setSelection] = useState({ key: candidatesKey, index: 0 });
  const candidateIndex = selection.key === candidatesKey ? selection.index : 0;

  const handleError = (event: React.SyntheticEvent<HTMLImageElement>) => {
    if (candidateIndex + 1 < candidates.length) {
      setSelection({ key: candidatesKey, index: candidateIndex + 1 });
      return;
    }

    onError?.(event);
  };

  return (
    <img
      {...props}
      ref={ref}
      src={candidates[candidateIndex] || undefined}
      onError={handleError}
    />
  );
});

NgaImage.displayName = "NgaImage";

export default NgaImage;
