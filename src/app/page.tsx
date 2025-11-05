"use client";

import type React from "react";
import { useRef, useState, useEffect } from "react";
import { QRCodeCanvas } from "qrcode.react";
import {
  FiDownload,
  FiCopy,
  FiCheck,
  FiX,
  FiUpload,
  FiClipboard,
} from "react-icons/fi";
import { BsQrCode } from "react-icons/bs";
import jsQR from "jsqr";

export default function Home() {
  const [inputText, setInputText] = useState<string>("");
  const [copied, setCopied] = useState<boolean>(false);
  const [activeTab, setActiveTab] = useState<"generate" | "read">("generate");
  const [scannedText, setScannedText] = useState<string>("");
  const [isScanning, setIsScanning] = useState<boolean>(false);
  const [scanError, setScanError] = useState<string>("");
  const [uploadedImage, setUploadedImage] = useState<string>("");
  const [scanAttempts, setScanAttempts] = useState<string[]>([]);
  const [pasteReady, setPasteReady] = useState<boolean>(false);

  // Refs
  const qrRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Clipboard paste functionality
  useEffect(() => {
    const handlePaste = (e: ClipboardEvent) => {
      if (activeTab !== "read") return;

      const items = e.clipboardData?.items;
      if (!items) return;

      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        if (item.type.indexOf("image") !== -1) {
          const file = item.getAsFile();
          if (file) {
            processImageFile(file);
          }
        }
      }
    };

    document.addEventListener("paste", handlePaste);
    return () => document.removeEventListener("paste", handlePaste);
  }, [activeTab]);

  const handleDownload = () => {
    const canvas = qrRef.current?.querySelector("canvas");
    if (!canvas) return;
    const pngUrl = canvas
      .toDataURL("image/png")
      .replace("image/png", "image/octet-stream");
    const link = document.createElement("a");
    link.href = pngUrl;
    link.download = "qr-code.png";
    link.click();
  };

  const handleCopy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.error("Copy Failed", err);
    }
  };

  const handleClear = () => {
    setInputText("");
  };

  // Função avançada para melhorar qualidade da imagem
  const enhanceImageQuality = (
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    method: string
  ) => {
    const imageData = ctx.getImageData(0, 0, width, height);
    const data = imageData.data;

    switch (method) {
      case "sharpen":
        // Filtro de nitidez
        const sharpenKernel = [0, -1, 0, -1, 5, -1, 0, -1, 0];
        applyConvolution(data, width, height, sharpenKernel, 1);
        break;

      case "edgeEnhance":
        // Realce de bordas
        const edgeKernel = [-1, -1, -1, -1, 8, -1, -1, -1, -1];
        applyConvolution(data, width, height, edgeKernel, 1);
        break;

      case "adaptiveThreshold":
        // Threshold adaptativo melhorado
        const blockSize = Math.max(15, Math.min(width, height) / 20);
        for (let y = 0; y < height; y++) {
          for (let x = 0; x < width; x++) {
            const idx = (y * width + x) * 4;

            // Calcular média local
            let sum = 0;
            let count = 0;
            const halfBlock = Math.floor(blockSize / 2);

            for (
              let by = Math.max(0, y - halfBlock);
              by < Math.min(height, y + halfBlock);
              by++
            ) {
              for (
                let bx = Math.max(0, x - halfBlock);
                bx < Math.min(width, x + halfBlock);
                bx++
              ) {
                const localIdx = (by * width + bx) * 4;
                const gray =
                  data[localIdx] * 0.299 +
                  data[localIdx + 1] * 0.587 +
                  data[localIdx + 2] * 0.114;
                sum += gray;
                count++;
              }
            }

            const localMean = sum / count;
            const currentGray =
              data[idx] * 0.299 + data[idx + 1] * 0.587 + data[idx + 2] * 0.114;
            const threshold = currentGray > localMean - 15 ? 255 : 0;

            data[idx] = threshold;
            data[idx + 1] = threshold;
            data[idx + 2] = threshold;
          }
        }
        break;

      case "morphology":
        // Operações morfológicas para limpar ruído
        const tempData = new Uint8ClampedArray(data);

        // Erosão seguida de dilatação (abertura)
        for (let y = 1; y < height - 1; y++) {
          for (let x = 1; x < width - 1; x++) {
            const idx = (y * width + x) * 4;
            let minVal = 255;

            // Verificar vizinhança 3x3
            for (let dy = -1; dy <= 1; dy++) {
              for (let dx = -1; dx <= 1; dx++) {
                const neighborIdx = ((y + dy) * width + (x + dx)) * 4;
                const gray =
                  tempData[neighborIdx] * 0.299 +
                  tempData[neighborIdx + 1] * 0.587 +
                  tempData[neighborIdx + 2] * 0.114;
                minVal = Math.min(minVal, gray);
              }
            }

            data[idx] = minVal;
            data[idx + 1] = minVal;
            data[idx + 2] = minVal;
          }
        }
        break;

      case "contrastStretch":
        // Estiramento de contraste
        let min = 255,
          max = 0;

        // Encontrar min e max
        for (let i = 0; i < data.length; i += 4) {
          const gray =
            data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114;
          min = Math.min(min, gray);
          max = Math.max(max, gray);
        }

        const range = max - min;
        if (range > 0) {
          for (let i = 0; i < data.length; i += 4) {
            const gray =
              data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114;
            const stretched = ((gray - min) / range) * 255;
            data[i] = stretched;
            data[i + 1] = stretched;
            data[i + 2] = stretched;
          }
        }
        break;
    }

    ctx.putImageData(imageData, 0, 0);
  };

  // Função para aplicar convolução
  const applyConvolution = (
    data: Uint8ClampedArray,
    width: number,
    height: number,
    kernel: number[],
    divisor: number
  ) => {
    const tempData = new Uint8ClampedArray(data);
    const kernelSize = Math.sqrt(kernel.length);
    const half = Math.floor(kernelSize / 2);

    for (let y = half; y < height - half; y++) {
      for (let x = half; x < width - half; x++) {
        let r = 0,
          g = 0,
          b = 0;

        for (let ky = 0; ky < kernelSize; ky++) {
          for (let kx = 0; kx < kernelSize; kx++) {
            const px = x + kx - half;
            const py = y + ky - half;
            const idx = (py * width + px) * 4;
            const weight = kernel[ky * kernelSize + kx];

            r += tempData[idx] * weight;
            g += tempData[idx + 1] * weight;
            b += tempData[idx + 2] * weight;
          }
        }

        const idx = (y * width + x) * 4;
        data[idx] = Math.max(0, Math.min(255, r / divisor));
        data[idx + 1] = Math.max(0, Math.min(255, g / divisor));
        data[idx + 2] = Math.max(0, Math.min(255, b / divisor));
      }
    }
  };

  // Função para tentar detectar em diferentes regiões da imagem
  const scanImageRegions = (
    canvas: HTMLCanvasElement,
    ctx: CanvasRenderingContext2D
  ) => {
    const { width, height } = canvas;
    const regions = [
      // Imagem completa
      { x: 0, y: 0, w: width, h: height, name: "Full image" },
      // Quadrantes
      { x: 0, y: 0, w: width / 2, h: height / 2, name: "Top-left" },
      { x: width / 2, y: 0, w: width / 2, h: height / 2, name: "Top-right" },
      { x: 0, y: height / 2, w: width / 2, h: height / 2, name: "Bottom-left" },
      {
        x: width / 2,
        y: height / 2,
        w: width / 2,
        h: height / 2,
        name: "Bottom-right",
      },
      // Centro
      {
        x: width / 4,
        y: height / 4,
        w: width / 2,
        h: height / 2,
        name: "Center",
      },
    ];

    for (const region of regions) {
      try {
        const imageData = ctx.getImageData(
          region.x,
          region.y,
          region.w,
          region.h
        );
        const code = jsQR(imageData.data, region.w, region.h, {
          inversionAttempts: "attemptBoth",
        });

        if (code) {
          return { code, region: region.name };
        }
      } catch (e) {
        // Região inválida, continuar
      }
    }

    return null;
  };

  const processImageFile = (file: File) => {
    setIsScanning(true);
    setScanError("");
    setScannedText("");
    setScanAttempts([]);

    const reader = new FileReader();
    reader.onload = (e) => {
      const imageUrl = e.target?.result as string;
      setUploadedImage(imageUrl);

      const img = new Image();
      img.onload = () => {
        const attempts: string[] = [];
        let foundCode = null;

        // Configurações expandidas para melhor detecção
        const scanConfigs = [
          // Tentativas básicas
          { scale: 1, filter: "none", name: "Original" },
          { scale: 2, filter: "none", name: "Scaled 2x" },
          { scale: 3, filter: "none", name: "Scaled 3x" },
          { scale: 4, filter: "none", name: "Scaled 4x" },

          // Com melhorias de qualidade
          { scale: 1, filter: "contrastStretch", name: "Contrast stretched" },
          {
            scale: 2,
            filter: "contrastStretch",
            name: "Contrast stretched 2x",
          },
          { scale: 1, filter: "sharpen", name: "Sharpened" },
          { scale: 2, filter: "sharpen", name: "Sharpened 2x" },
          { scale: 1, filter: "adaptiveThreshold", name: "Adaptive threshold" },
          {
            scale: 2,
            filter: "adaptiveThreshold",
            name: "Adaptive threshold 2x",
          },
          {
            scale: 3,
            filter: "adaptiveThreshold",
            name: "Adaptive threshold 3x",
          },

          // Técnicas avançadas
          { scale: 1, filter: "edgeEnhance", name: "Edge enhanced" },
          { scale: 2, filter: "edgeEnhance", name: "Edge enhanced 2x" },
          { scale: 1, filter: "morphology", name: "Morphology cleaned" },
          { scale: 2, filter: "morphology", name: "Morphology cleaned 2x" },

          // Combinações
          { scale: 1.5, filter: "contrastStretch", name: "Contrast 1.5x" },
          { scale: 2.5, filter: "adaptiveThreshold", name: "Adaptive 2.5x" },
        ];

        for (const config of scanConfigs) {
          if (foundCode) break;

          attempts.push(`Trying: ${config.name}`);

          try {
            const canvas = document.createElement("canvas");
            const ctx = canvas.getContext("2d");
            if (!ctx) {
              attempts.push(`❌ Canvas error with ${config.name}`);
              continue;
            }

            // Configurar canvas
            canvas.width = img.width * config.scale;
            canvas.height = img.height * config.scale;

            // Desenhar imagem
            ctx.imageSmoothingEnabled = config.scale > 1;
            ctx.imageSmoothingQuality = "high";
            ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

            // Aplicar melhorias
            if (config.filter !== "none") {
              enhanceImageQuality(
                ctx,
                canvas.width,
                canvas.height,
                config.filter
              );
            }

            // Tentar detectar em diferentes regiões
            const result = scanImageRegions(canvas, ctx);
            if (result && result.code && result.code.data) {
              foundCode = result.code;
              attempts.push(
                `✅ Found in ${result.region} using ${config.name}`
              );
              attempts.push(
                `📄 Content: ${result.code.data.substring(0, 50)}...`
              );
              break;
            } else {
              attempts.push(`❌ Not found with ${config.name}`);
            }
          } catch (error) {
            attempts.push(`❌ Error with ${config.name}: ${error}`);
          }
        }

        setScanAttempts([...attempts]);

        if (foundCode && foundCode.data && foundCode.data.trim().length > 0) {
          setScannedText(foundCode.data.trim());
          setScanError("");
          attempts.push(`🎉 SUCCESS: QR Code detected successfully!`);
        } else {
          setScannedText("");
          setScanError(
            "QR Code não encontrado. Tente uma imagem com melhor qualidade, maior resolução ou QR code mais nítido."
          );
        }

        setScanAttempts([...attempts]);
        setIsScanning(false);
      };

      img.crossOrigin = "anonymous";
      img.src = imageUrl;
    };
    reader.readAsDataURL(file);
  };

  const handleImageUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    processImageFile(file);
  };

  const handleFileSelect = () => {
    fileInputRef.current?.click();
  };

  const handlePasteClick = async () => {
    try {
      const clipboardItems = await navigator.clipboard.read();
      for (const clipboardItem of clipboardItems) {
        for (const type of clipboardItem.types) {
          if (type.startsWith("image/")) {
            const blob = await clipboardItem.getType(type);
            const file = new File([blob], "clipboard-image.png", { type });
            processImageFile(file);
            return;
          }
        }
      }
      setScanError(
        "Nenhuma imagem encontrada no clipboard. Copie uma imagem primeiro."
      );
    } catch (err) {
      setScanError(
        "Erro ao acessar clipboard. Use Ctrl+V para colar ou faça upload manual."
      );
    }
  };

  const clearScanResults = () => {
    setScannedText("");
    setScanError("");
    setUploadedImage("");
    setScanAttempts([]);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  return (
    <div className="min-h-screen w-full flex items-center justify-center bg-gradient-to-br from-rose-400 to-indigo-400 p-4">
      <div className="w-full max-w-md bg-white rounded-3xl shadow-lg shadow-black/40 hover:shadow-2xl hover:scale-105 transition-all ease-in-out duration-300">
        {/* Header */}
        <div className="flex flex-col items-center p-8 pb-4">
          <div className="w-18 h-18 flex flex-col items-center justify-center rounded-full bg-gradient-to-r from-rose-400 to-indigo-400 mb-2">
            <BsQrCode className="w-10 h-10 text-white" />
          </div>
          <h1 className="text-xl font-semibold text-gray-800 mb-1">
            QR Code Tools
          </h1>
          <p className="text-gray-500 text-sm text-center">
            Generate QR codes or read them from images
          </p>
        </div>

        {/* Tabs */}
        <div className="flex mx-8 mb-6">
          <button
            onClick={() => setActiveTab("generate")}
            className={`flex-1 py-2 px-4 rounded-l-lg font-medium transition-colors ${
              activeTab === "generate"
                ? "bg-blue-500 text-white"
                : "bg-gray-100 text-gray-600 hover:bg-gray-200"
            }`}
          >
            Generate
          </button>
          <button
            onClick={() => setActiveTab("read")}
            className={`flex-1 py-2 px-4 rounded-r-lg font-medium transition-colors ${
              activeTab === "read"
                ? "bg-blue-500 text-white"
                : "bg-gray-100 text-gray-600 hover:bg-gray-200"
            }`}
          >
            Read
          </button>
        </div>

        {/* Generate Tab */}
        {activeTab === "generate" && (
          <div className="px-8 pb-8">
            <textarea
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              placeholder="Type text or URL..."
              className="w-full mb-5 px-4 py-3 bg-gray-50 border border-gray-200 rounded-lg focus:ring-2 focus:ring-blue-400 outline-none resize-none text-gray-700 placeholder-gray-400 shadow-sm transition duration-300"
              rows={3}
            />

            <div className="mb-5 flex items-center justify-center w-full">
              <div
                className="bg-white border border-gray-200 rounded-xl shadow-sm flex items-center justify-center p-4 min-h-[200px] w-full"
                ref={qrRef}
              >
                {inputText.trim() ? (
                  <QRCodeCanvas
                    value={inputText}
                    size={200}
                    className="rounded"
                  />
                ) : (
                  <BsQrCode className="w-16 h-16 mb-2 text-gray-300" />
                )}
              </div>
            </div>

            <div className="flex flex-col gap-3">
              <div className="flex gap-3">
                <button
                  onClick={handleDownload}
                  disabled={!inputText.trim()}
                  className="flex-1 flex items-center justify-center gap-2 px-4 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600 disabled:bg-gray-200 disabled:text-gray-400 disabled:cursor-not-allowed transition cursor-pointer"
                  type="button"
                >
                  <FiDownload className="w-4 h-4" />
                  Download
                </button>
                <button
                  onClick={() => handleCopy(inputText)}
                  disabled={!inputText.trim()}
                  className="flex-1 flex items-center justify-center gap-2 px-4 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 disabled:bg-gray-200 disabled:text-gray-400 disabled:cursor-not-allowed transition cursor-pointer"
                  type="button"
                >
                  {copied ? (
                    <FiCheck className="w-4 h-4 text-green-500" />
                  ) : (
                    <FiCopy className="w-4 h-4" />
                  )}
                  {copied ? "Copied!" : "Copy"}
                </button>
              </div>
              <button
                onClick={handleClear}
                disabled={!inputText.trim()}
                className="w-full flex items-center justify-center gap-2 px-4 py-2 bg-red-50 text-red-500 rounded-lg hover:bg-red-100 disabled:bg-gray-200 disabled:text-gray-400 disabled:cursor-not-allowed transition cursor-pointer"
                type="button"
              >
                <FiX className="w-4 h-4" />
                Clear
              </button>
            </div>
          </div>
        )}

        {/* Read Tab */}
        {activeTab === "read" && (
          <div className="px-8 pb-8">
            <input
              type="file"
              accept="image/*"
              onChange={handleImageUpload}
              ref={fileInputRef}
              className="hidden"
            />

            {/* Upload Options */}
            <div className="mb-5 space-y-3">
              <button
                onClick={handleFileSelect}
                disabled={isScanning}
                className="w-full flex items-center justify-center gap-2 px-4 py-6 border-2 border-dashed border-gray-300 rounded-lg hover:border-blue-400 hover:bg-blue-50 transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
              >
                {isScanning ? (
                  <>
                    <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-blue-500"></div>
                    <span className="text-gray-600">
                      Scanning with enhanced detection...
                    </span>
                  </>
                ) : (
                  <>
                    <FiUpload className="w-6 h-6 text-gray-400" />
                    <div className="text-center">
                      <p className="text-gray-600 font-medium">Upload Image</p>
                      <p className="text-gray-400 text-sm">
                        Enhanced detection for low quality images
                      </p>
                    </div>
                  </>
                )}
              </button>

              <button
                onClick={handlePasteClick}
                disabled={isScanning}
                className="w-full flex items-center justify-center gap-2 px-4 py-3 bg-purple-50 border border-purple-200 text-purple-700 rounded-lg hover:bg-purple-100 transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
              >
                <FiClipboard className="w-4 h-4" />
                <span>Paste from Clipboard</span>
              </button>

              <p className="text-xs text-gray-500 text-center">
                💡 Tip: Copy an image and paste it here, or use Ctrl+V
              </p>
            </div>

            {/* Image Preview */}
            {uploadedImage && (
              <div className="mb-5">
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Uploaded Image:
                </label>
                <div className="bg-gray-50 border border-gray-200 rounded-lg p-2">
                  <img
                    src={uploadedImage || "/placeholder.svg"}
                    alt="Uploaded"
                    className="w-full h-32 object-contain rounded"
                  />
                </div>
              </div>
            )}

            {/* Clear button */}
            {uploadedImage && (
              <div className="mb-5">
                <button
                  onClick={clearScanResults}
                  className="w-full flex items-center justify-center gap-2 px-4 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 transition cursor-pointer"
                >
                  <FiX className="w-4 h-4" />
                  Clear & Try Another Image
                </button>
              </div>
            )}

            {/* Scan Attempts Debug */}
            {scanAttempts.length > 0 && (
              <div className="mb-5">
                <details className="bg-gray-50 border border-gray-200 rounded-lg p-3">
                  <summary className="cursor-pointer text-sm font-medium text-gray-700">
                    Detection Attempts ({scanAttempts.length})
                  </summary>
                  <div className="mt-2 space-y-1 max-h-40 overflow-y-auto">
                    {scanAttempts.map((attempt, index) => (
                      <p
                        key={index}
                        className="text-xs text-gray-600 font-mono"
                      >
                        {attempt}
                      </p>
                    ))}
                  </div>
                </details>
              </div>
            )}

            {/* Results */}
            {scannedText && (
              <div className="mb-5">
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Scanned Text:
                </label>
                <div className="bg-green-50 border border-green-200 rounded-lg p-4">
                  <p className="text-green-800 break-all">{scannedText}</p>
                </div>
                <div className="flex gap-3 mt-3">
                  <button
                    onClick={() => handleCopy(scannedText)}
                    className="flex-1 flex items-center justify-center gap-2 px-4 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600 transition cursor-pointer"
                  >
                    {copied ? (
                      <FiCheck className="w-4 h-4" />
                    ) : (
                      <FiCopy className="w-4 h-4" />
                    )}
                    {copied ? "Copied!" : "Copy"}
                  </button>
                  <button
                    onClick={clearScanResults}
                    className="flex-1 flex items-center justify-center gap-2 px-4 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 transition cursor-pointer"
                  >
                    <FiX className="w-4 h-4" />
                    Clear
                  </button>
                </div>
              </div>
            )}

            {scanError && (
              <div className="mb-5">
                <div className="bg-red-50 border border-red-200 rounded-lg p-4">
                  <p className="text-red-800 text-sm">{scanError}</p>
                </div>
                <button
                  onClick={clearScanResults}
                  className="w-full mt-3 flex items-center justify-center gap-2 px-4 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 transition cursor-pointer"
                >
                  <FiX className="w-4 h-4" />
                  Try Again
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
