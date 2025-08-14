import { useRef } from "react";
import * as XLSX from "xlsx";
import { type SubtitleItem } from "../youtube-utils";

interface ExcelUploadProps {
  onSubtitlesLoad: (subtitles: SubtitleItem[]) => void;
  className?: string;
}

export function ExcelUpload({ onSubtitlesLoad, className }: ExcelUploadProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const parseExcel = (file: File): Promise<SubtitleItem[]> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();

      reader.onload = (e) => {
        try {
          const data = e.target?.result;
          console.log("File data type:", typeof data);
          console.log("File data length:", data?.toString().length);

          const workbook = XLSX.read(data, { type: "binary" });
          console.log("Workbook created successfully");
          console.log("Sheet names:", workbook.SheetNames);

          // Get the first worksheet
          const firstSheetName = workbook.SheetNames[0];
          const worksheet = workbook.Sheets[firstSheetName];

          // Convert to JSON array
          const jsonData = XLSX.utils.sheet_to_json(worksheet, { header: 1 });
          
          console.log('Raw Excel data (first 10 rows):', jsonData.slice(0, 10));
          console.log('Total rows:', jsonData.length);

          // Skip header row if present (check if first row contains text headers)
          const startIndex =
            Array.isArray(jsonData[0]) &&
            jsonData[0].some(
              (cell: any) =>
                typeof cell === "string" &&
                (cell.toLowerCase().includes("start") ||
                  cell.toLowerCase().includes("time") ||
                  cell.toLowerCase().includes("text"))
            )
              ? 1
              : 0;

          const parsedSubtitles: SubtitleItem[] = [];

          for (let i = startIndex; i < jsonData.length; i++) {
            const row = jsonData[i] as any[];
            if (!row || row.length < 2) continue;

            const rawTime = row[0];
            console.log(`Row ${i}: rawTime =`, rawTime, `type:`, typeof rawTime);
            
            let start = 0;
            if (typeof rawTime === 'string') {
              const timeStr = rawTime.trim();
              
              if (timeStr.endsWith('s')) {
                // Handle format like "58s" - just seconds
                start = parseFloat(timeStr.replace('s', '')) || 0;
              } else if (timeStr.includes(':')) {
                // Handle time format like "1:01" (MM:SS) or "1:00:02" (HH:MM:SS)
                const timeParts = timeStr.split(':');
                
                // Filter out invalid parts and convert to numbers
                const validParts = timeParts
                  .filter(part => part.trim() !== '' && !isNaN(parseFloat(part.trim())))
                  .map(part => parseFloat(part.trim()));
                
                if (validParts.length === 3) {
                  // HH:MM:SS format
                  start = validParts[0] * 3600 + validParts[1] * 60 + validParts[2];
                } else if (validParts.length === 2) {
                  // MM:SS format
                  start = validParts[0] * 60 + validParts[1];
                } else if (validParts.length === 1) {
                  // Just one number, treat as seconds
                  start = validParts[0];
                }
              } else {
                // Try to parse as plain number
                start = parseFloat(timeStr) || 0;
              }
            } else if (typeof rawTime === 'number') {
              start = rawTime;
            }
            
            console.log(`Parsed start time: ${start} seconds`);
            const text = String(row[1] || ""); // English subtitles in column B

            // Calculate duration from time difference to next subtitle
            let duration = 3; // Default 3 seconds
            if (i + 1 < jsonData.length) {
              const nextRow = jsonData[i + 1] as any[];
              if (nextRow && nextRow.length > 0) {
                const nextStart = parseFloat(nextRow[0]) || 0;
                duration = Math.max(0.5, nextStart - start);
              }
            }

            if (text.trim()) {
              parsedSubtitles.push({
                start,
                duration,
                text: text.trim(),
              });
            }
          }

          resolve(parsedSubtitles);
        } catch (error) {
          console.error("Detailed Excel parsing error:", error);
          console.error("Error stack:", (error as Error).stack);
          reject(error);
        }
      };

      reader.onerror = () => reject(new Error("Failed to read file"));
      reader.readAsBinaryString(file);
    });
  };

  const handleFileUpload = async (
    event: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = event.target.files?.[0];
    if (!file) return;

    try {
      const subtitles = await parseExcel(file);

      if (subtitles.length > 0) {
        onSubtitlesLoad(subtitles);
      } else {
        alert(
          "No valid subtitle data found in the Excel file. Expected format: start,duration,text"
        );
      }
    } catch (error) {
      console.error("Error reading Excel file:", error);
      alert(
        "Error reading Excel file. Please make sure it is a valid Excel file."
      );
    }

    // Reset input
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  return (
    <div className={className}>
      <div className="border-2 border-dashed border-gray-300 rounded-lg p-6 text-center hover:border-gray-400 transition-colors">
        <input
          ref={fileInputRef}
          type="file"
          accept=".xlsx,.xls"
          onChange={handleFileUpload}
          className="hidden"
          id="excel-upload"
        />
        <label
          htmlFor="excel-upload"
          className="cursor-pointer flex flex-col items-center"
        >
          <svg
            className="w-8 h-8 text-gray-400 mb-2"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12"
            />
          </svg>
          <span className="text-sm font-medium text-gray-900">
            Upload Excel Subtitles
          </span>
          <span className="text-xs text-gray-500 mt-1">
            Excel format: start,duration,text
          </span>
        </label>
      </div>
    </div>
  );
}
