"use client";

import { useState, useRef } from "react";
import Link from "next/link";
import { useAuthStore } from "@/stores/auth";
import { api } from "@/lib/api/client";
import { type CreateOrderInput } from "@/lib/validations/order";
import {
  parseCSV, autoMapColumns, mapRowsToOrders, validateRows, generateSampleCSV,
  type CSVValidationError,
} from "@/features/orders/csv-parser";
import { PageContainer } from "@/components/layout/page-container";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { ArrowLeft, Upload, Download, FileText, Check, AlertTriangle, Loader2, ArrowRight } from "lucide-react";

type ImportStep = "upload" | "validate" | "preview" | "importing" | "result";

export default function BulkImportPage() {
  const user = useAuthStore((s) => s.user);
  const merchantId = user?.merchantId ?? "";
  const { toast } = useToast();
  const fileRef = useRef<HTMLInputElement>(null);

  const [step, setStep] = useState<ImportStep>("upload");
  const [fileName, setFileName] = useState("");
  const [validRows, setValidRows] = useState<CreateOrderInput[]>([]);
  const [errors, setErrors] = useState<CSVValidationError[]>([]);
  const [duplicateCount, setDuplicateCount] = useState(0);
  const [totalParsed, setTotalParsed] = useState(0);

  // Import progress
  const [importProgress, setImportProgress] = useState(0);
  const [importSuccess, setImportSuccess] = useState(0);
  const [importFailed, setImportFailed] = useState(0);

  function handleFile(file: File) {
    if (!file.name.endsWith(".csv")) {
      toast({ title: "Invalid file", description: "Please upload a CSV file.", variant: "destructive" });
      return;
    }

    setFileName(file.name);
    const reader = new FileReader();
    reader.onload = (e) => {
      const text = e.target?.result as string;
      processCSV(text);
    };
    reader.readAsText(file);
  }

  function processCSV(text: string) {
    const { headers, rows } = parseCSV(text);
    if (rows.length === 0) {
      toast({ title: "Empty file", description: "No data rows found in CSV.", variant: "warning" });
      return;
    }

    setTotalParsed(rows.length);
    const columnMapping = autoMapColumns(headers);
    const mapped = mapRowsToOrders(rows, columnMapping, merchantId);
    const result = validateRows(mapped);

    setValidRows(result.valid);
    setErrors(result.errors);
    setDuplicateCount(result.duplicateIndices.length);
    setStep("validate");
  }

  async function startImport() {
    setStep("importing");
    setImportProgress(0);
    setImportSuccess(0);
    setImportFailed(0);

    let success = 0;
    let failed = 0;

    for (let i = 0; i < validRows.length; i++) {
      try {
        await api.orders.create(validRows[i]!);
        success++;
      } catch {
        failed++;
      }
      setImportProgress(i + 1);
      setImportSuccess(success);
      setImportFailed(failed);
    }

    setStep("result");
    toast({
      title: "Import complete",
      description: `${success} orders created, ${failed} failed.`,
      variant: failed > 0 ? "warning" : "success",
    });
  }

  function downloadSample() {
    const csv = generateSampleCSV();
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "synegrow-import-template.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  function downloadErrors() {
    const csv = ["Row,Field,Error", ...errors.map((e) => `${e.row},"${e.field}","${e.message}"`)].join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "synegrow-import-errors.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  function handleDrop(e: React.DragEvent) {
    e.preventDefault();
    const file = e.dataTransfer.files[0];
    if (file) handleFile(file);
  }

  function resetImport() {
    setStep("upload");
    setFileName("");
    setValidRows([]);
    setErrors([]);
    setDuplicateCount(0);
    setTotalParsed(0);
    setImportProgress(0);
    setImportSuccess(0);
    setImportFailed(0);
  }

  return (
    <PageContainer title="Bulk Import" description="Import orders from CSV">
      <Link href="/merchant/orders" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground mb-2">
        <ArrowLeft className="size-3" />
        Back to Orders
      </Link>

      {step === "upload" && (
        <Card>
          <CardHeader>
            <CardTitle className="text-sm font-medium">Upload CSV File</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div
              onDragOver={(e) => e.preventDefault()}
              onDrop={handleDrop}
              onClick={() => fileRef.current?.click()}
              className="flex flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed border-muted-foreground/25 bg-muted/30 p-12 cursor-pointer hover:border-primary/50 transition-colors"
            >
              <Upload className="size-10 text-muted-foreground" />
              <p className="text-sm font-medium">Drop a CSV file here or click to browse</p>
              <p className="text-xs text-muted-foreground">Maximum 500 rows</p>
            </div>
            <input
              ref={fileRef}
              type="file"
              accept=".csv"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) handleFile(file);
              }}
            />
            <Button variant="outline" size="sm" onClick={downloadSample}>
              <Download className="mr-1.5 size-4" />
              Download Sample Template
            </Button>
          </CardContent>
        </Card>
      )}

      {step === "validate" && (
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-sm font-medium flex items-center gap-2">
                <FileText className="size-4" />
                Validation Results — {fileName}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-4">
                <StatBox label="Total Rows" value={totalParsed} />
                <StatBox label="Valid" value={validRows.length} variant="success" />
                <StatBox label="Errors" value={errors.length} variant={errors.length > 0 ? "danger" : "default"} />
                <StatBox label="Duplicates" value={duplicateCount} variant={duplicateCount > 0 ? "warning" : "default"} />
              </div>

              {errors.length > 0 && (
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <h4 className="text-sm font-medium flex items-center gap-1">
                      <AlertTriangle className="size-3 text-danger" />
                      Errors
                    </h4>
                    <Button variant="ghost" size="sm" onClick={downloadErrors}>
                      <Download className="mr-1 size-3" />
                      Export Errors
                    </Button>
                  </div>
                  <div className="max-h-48 overflow-auto rounded border">
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="border-b bg-muted/50">
                          <th className="p-2 text-left font-medium">Row</th>
                          <th className="p-2 text-left font-medium">Field</th>
                          <th className="p-2 text-left font-medium">Error</th>
                        </tr>
                      </thead>
                      <tbody>
                        {errors.slice(0, 50).map((err, i) => (
                          <tr key={i} className="border-b">
                            <td className="p-2 tabular-nums">{err.row}</td>
                            <td className="p-2 font-mono">{err.field}</td>
                            <td className="p-2 text-danger">{err.message}</td>
                          </tr>
                        ))}
                        {errors.length > 50 && (
                          <tr>
                            <td colSpan={3} className="p-2 text-center text-muted-foreground">
                              ... and {errors.length - 50} more errors
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          <div className="flex justify-between">
            <Button variant="outline" onClick={resetImport}>
              <ArrowLeft className="mr-1.5 size-4" />
              Upload Different File
            </Button>
            {validRows.length > 0 && (
              <Button onClick={() => setStep("preview")}>
                Preview {validRows.length} Valid Orders
                <ArrowRight className="ml-1.5 size-4" />
              </Button>
            )}
          </div>
        </div>
      )}

      {step === "preview" && (
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-sm font-medium">
                Import Preview — {validRows.length} orders
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="max-h-96 overflow-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b bg-muted/50">
                      <th className="p-2 text-left font-medium">#</th>
                      <th className="p-2 text-left font-medium">Customer</th>
                      <th className="p-2 text-left font-medium">Service</th>
                      <th className="p-2 text-left font-medium">Delivery City</th>
                      <th className="p-2 text-left font-medium">PIN</th>
                      <th className="p-2 text-left font-medium">Item</th>
                      <th className="p-2 text-right font-medium">Weight</th>
                    </tr>
                  </thead>
                  <tbody>
                    {validRows.slice(0, 100).map((row, i) => (
                      <tr key={i} className="border-b">
                        <td className="p-2 tabular-nums">{i + 1}</td>
                        <td className="p-2">{row.customer.name || "—"}</td>
                        <td className="p-2">{row.serviceType}</td>
                        <td className="p-2">{row.deliveryAddress.city}</td>
                        <td className="p-2 font-mono">{row.deliveryAddress.pinCode}</td>
                        <td className="p-2">{row.items[0]?.name ?? "—"}</td>
                        <td className="p-2 text-right tabular-nums">{row.weightGrams}g</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {validRows.length > 100 && (
                <p className="text-xs text-muted-foreground text-center mt-2">
                  Showing first 100 of {validRows.length} rows
                </p>
              )}
            </CardContent>
          </Card>

          <div className="flex justify-between">
            <Button variant="outline" onClick={() => setStep("validate")}>
              <ArrowLeft className="mr-1.5 size-4" />
              Back
            </Button>
            <Button onClick={startImport}>
              <Upload className="mr-1.5 size-4" />
              Import {validRows.length} Orders
            </Button>
          </div>
        </div>
      )}

      {step === "importing" && (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-12 space-y-4">
            <Loader2 className="size-8 animate-spin text-primary" />
            <p className="text-sm font-medium">Importing orders...</p>
            <div className="w-full max-w-xs">
              <div className="h-2 rounded-full bg-muted overflow-hidden">
                <div
                  className="h-full bg-primary transition-[width] duration-300"
                  style={{ width: `${(importProgress / validRows.length) * 100}%` }}
                />
              </div>
              <p className="text-xs text-muted-foreground text-center mt-2">
                {importProgress} / {validRows.length} · {importSuccess} success · {importFailed} failed
              </p>
            </div>
          </CardContent>
        </Card>
      )}

      {step === "result" && (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-12 space-y-6">
            <div className="flex size-16 items-center justify-center rounded-full bg-success/10">
              <Check className="size-8 text-success" />
            </div>
            <div className="text-center">
              <h3 className="text-lg font-heading font-bold">Import Complete</h3>
              <p className="text-sm text-muted-foreground mt-1">
                {importSuccess} orders created, {importFailed} failed
              </p>
            </div>
            <div className="flex gap-3">
              <Link href="/merchant/orders">
                <Button>View Orders</Button>
              </Link>
              <Button variant="outline" onClick={resetImport}>
                Import More
              </Button>
            </div>
          </CardContent>
        </Card>
      )}
    </PageContainer>
  );
}

function StatBox({ label, value, variant = "default" }: { label: string; value: number; variant?: "default" | "success" | "danger" | "warning" }) {
  const colors = {
    default: "",
    success: "text-success",
    danger: "text-danger",
    warning: "text-warning",
  };
  return (
    <div className="rounded-lg border p-3 text-center">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className={`text-xl font-bold tabular-nums ${colors[variant]}`}>{value}</p>
    </div>
  );
}
