import { ImageResponse } from "next/og";

export const size = { width: 32, height: 32 };
export const contentType = "image/png";

export default function Icon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: 32,
          height: 32,
          borderRadius: 8,
          background: "linear-gradient(135deg, #1c4672 0%, #2f6fae 100%)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          fontSize: 13,
          fontWeight: 800,
          color: "white",
          letterSpacing: -1,
          fontFamily: "sans-serif",
        }}
      >
        OA
      </div>
    ),
    { ...size },
  );
}
