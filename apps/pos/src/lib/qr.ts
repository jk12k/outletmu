import QRCode from "qrcode";

const qrOptions = {
  errorCorrectionLevel: "H" as const,
  margin: 4,
  color: {
    dark: "#14213D",
    light: "#FFFFFF"
  }
};

export function buildTableMenuUrl(_outletSlug: string, tableToken: string) {
  const baseUrl =
    process.env.NEXT_PUBLIC_APP_URL ||
    (typeof window !== "undefined" ? window.location.origin : "");
  const path = `/scan/${encodeURIComponent(tableToken)}`;

  if (!baseUrl) {
    return path;
  }

  return `${baseUrl.replace(/\/$/, "")}${path}`;
}

export async function generateQrSvg(url: string) {
  return QRCode.toString(url, {
    ...qrOptions,
    type: "svg",
    width: 1024
  });
}

export async function generateQrPngDataUrl(url: string) {
  return QRCode.toDataURL(url, {
    ...qrOptions,
    type: "image/png",
    width: 1024
  });
}
