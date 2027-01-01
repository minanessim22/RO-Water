/*
 * Type declarations for the vendored Project Nayuki QR Code generator
 * (MIT License, https://www.nayuki.io/page/qr-code-generator-library).
 * The runtime file is src/vendor/qrcodegen.js, compiled from the library's
 * typescript-javascript/qrcodegen.ts. Only the members used by this app are
 * declared here.
 */
export namespace qrcodegen {
  export class QrCode {
    static encodeText(text: string, ecl: QrCode.Ecc): QrCode;
    readonly size: number;
    readonly version: number;
    readonly mask: number;
    readonly errorCorrectionLevel: QrCode.Ecc;
    getModule(x: number, y: number): boolean;
  }

  export namespace QrCode {
    export enum Ecc {
      LOW = 0,
      MEDIUM = 1,
      QUARTILE = 2,
      HIGH = 3,
    }
  }
}
