import * as XLSXNamespace from 'xlsx-js-style';
import ExcelJSNamespace from 'exceljs';
import { showAppToast } from './showAppToast';

const XLSX = XLSXNamespace?.utils
  ? XLSXNamespace
  : XLSXNamespace?.default?.utils
    ? XLSXNamespace.default
    : typeof window !== 'undefined' && window.XLSX?.utils
      ? window.XLSX
      : XLSXNamespace?.default || XLSXNamespace;

const ExcelJS = ExcelJSNamespace?.Workbook
  ? ExcelJSNamespace
  : ExcelJSNamespace?.default?.Workbook
    ? ExcelJSNamespace.default
    : ExcelJSNamespace;

/**
 * Export facilities work orders / jobs to Excel (.xlsx)
 */
export const exportFacilityJobsToExcel = (jobsList = [], mode = 'filtered') => {
  if (!jobsList || jobsList.length === 0) {
    showAppToast('No work orders available to export.');
    return;
  }

  const exportData = jobsList.map((j, idx) => ({
    'Sl. No': idx + 1,
    'Job Reference': j.id || '',
    'Work Order Title / Issue': j.title || '',
    'Facility Site Location': j.siteName || '',
    'Engineering Category': j.category || '',
    'Priority Level': j.priority || '',
    'Current Status': j.status || '',
    'Lead Engineer': j.leadEngineer || '',
    'Assigned Team Members': Array.isArray(j.assignedEngineers) ? j.assignedEngineers.join(', ') : '',
    'Scheduled Execution Date': j.scheduledDate || '',
    'Target SLA / Handover Date': j.targetCompletionDate || '',
    'Estimated Budget (AED)': j.estimatedCost || 0,
    'Actual Execution Cost (AED)': j.actualCost || 0,
    'Client Organization': j.clientName || '',
    'Client Contact Person': j.clientContact || '',
    'WhatsApp / Mobile': j.clientPhone || '',
    'Client Email': j.clientEmail || '',
    'Scope of Work': j.scopeOfWork || '',
    'Created Date': j.createdAt ? new Date(j.createdAt).toLocaleDateString() : '',
    'Last Updated': j.updatedAt ? new Date(j.updatedAt).toLocaleString() : ''
  }));

  const worksheet = XLSX.utils.json_to_sheet(exportData);

  worksheet['!cols'] = [
    { wch: 8 },
    { wch: 16 },
    { wch: 38 },
    { wch: 28 },
    { wch: 22 },
    { wch: 14 },
    { wch: 16 },
    { wch: 20 },
    { wch: 28 },
    { wch: 16 },
    { wch: 16 },
    { wch: 18 },
    { wch: 18 },
    { wch: 28 },
    { wch: 22 },
    { wch: 18 },
    { wch: 25 },
    { wch: 45 },
    { wch: 14 },
    { wch: 20 }
  ];

  const workbook = XLSX.utils.book_new();
  const sheetName = mode === 'filtered' ? 'Filtered Work Orders' : 'All Work Orders';

  XLSX.utils.book_append_sheet(workbook, worksheet, sheetName);

  const now = new Date();
  const dateStr = now.toISOString().split('T')[0];
  const timeStr = `${String(now.getHours()).padStart(2, '0')}${String(now.getMinutes()).padStart(2, '0')}`;

  const filename = mode === 'filtered'
    ? `AlBazzam_Jobs_Filtered_${dateStr}_${timeStr}.xlsx`
    : `AlBazzam_Jobs_All_${dateStr}_${timeStr}.xlsx`;

  XLSX.writeFile(workbook, filename);
};

/**
 * Export facilities work orders to Microsoft Word (.doc)
 */
export const exportFacilityJobsToWord = (jobsList = [], mode = 'filtered') => {
  if (!jobsList || jobsList.length === 0) {
    showAppToast('No work orders available to export.');
    return;
  }

  const now = new Date();

  const dateFormatted = now.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric'
  });

  const timeFormatted = now.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit'
  });

  const rowsHtml = jobsList.map((j, idx) => `
    <tr style="border-bottom: 1px solid #e2e8f0; ${idx % 2 === 0 ? 'background-color: #ffffff;' : 'background-color: #f8fafc;'}">
      <td style="padding: 10px; font-weight: bold; color: #047857; font-family: monospace;">
        ${j.id || ''}
      </td>

      <td style="padding: 10px; font-weight: 600; color: #0f172a;">
        ${j.title || ''}
        <br/>
        <span style="font-size: 11px; color: #64748b;">
          ${j.category || ''}
        </span>
      </td>

      <td style="padding: 10px; color: #334155;">
        <strong>${j.siteName || ''}</strong>
        <br/>
        <span style="font-size: 11px; color: #64748b;">
          ${j.clientName || ''}
        </span>
      </td>

      <td style="padding: 10px; text-align: center;">
        <span style="display: inline-block; padding: 3px 8px; border-radius: 4px; font-size: 11px; font-weight: bold; ${j.priority === 'Emergency' || j.priority === 'Critical'
      ? 'background: #fee2e2; color: #991b1b;'
      : j.priority === 'Urgent'
        ? 'background: #fef3c7; color: #92400e;'
        : 'background: #e0f2fe; color: #075985;'
    }">
          ${j.priority}
        </span>
      </td>

      <td style="padding: 10px; text-align: center;">
        <span style="display: inline-block; padding: 3px 8px; border-radius: 4px; font-size: 11px; font-weight: bold; ${j.status === 'Completed'
      ? 'background: #dcfce7; color: #166534;'
      : 'background: #f1f5f9; color: #334155;'
    }">
          ${j.status}
        </span>
      </td>

      <td style="padding: 10px; color: #334155;">
        ${j.leadEngineer || 'Assigned'}
        <br/>
        <span style="font-size: 11px; color: #64748b;">
          ${Array.isArray(j.assignedEngineers) ? j.assignedEngineers.join(', ') : ''}
        </span>
      </td>

      <td style="padding: 10px; font-family: monospace; color: #334155;">
        ${j.scheduledDate || 'Immediate'}
      </td>

      <td style="padding: 10px; text-align: right; font-family: monospace; font-weight: bold; color: #047857;">
        ${(j.estimatedCost || 0).toLocaleString()} AED
      </td>
    </tr>
  `).join('');

  const wordContent = `
    <html xmlns:o='urn:schemas-microsoft-com:office:office'
          xmlns:w='urn:schemas-microsoft-com:office:word'
          xmlns='http://www.w3.org/TR/REC-html40'>

    <head>
      <meta charset='utf-8'>

      <title>Al Bazzam Facilities Work Orders Report</title>

      <style>
        body {
          font-family: 'Segoe UI', Calibri, Arial, sans-serif;
          margin: 30px;
          color: #0f172a;
          line-height: 1.4;
        }

        .header {
          border-bottom: 3px solid #059669;
          padding-bottom: 15px;
          margin-bottom: 25px;
        }

        .logo-title {
          font-size: 22px;
          font-weight: bold;
          color: #064e3b;
          letter-spacing: -0.5px;
        }

        .subtitle {
          font-size: 13px;
          color: #64748b;
          margin-top: 4px;
        }

        .meta-strip {
          background: #f0fdf4;
          border: 1px solid #bbf7d0;
          border-radius: 6px;
          padding: 12px 16px;
          margin-bottom: 25px;
        }

        table {
          width: 100%;
          border-collapse: collapse;
          font-size: 12px;
          margin-top: 15px;
        }

        th {
          background: #064e3b;
          color: #ffffff;
          padding: 10px;
          text-align: left;
          font-size: 11px;
          text-transform: uppercase;
          letter-spacing: 0.5px;
        }

        .footer {
          margin-top: 40px;
          padding-top: 15px;
          border-top: 1px solid #cbd5e1;
          font-size: 11px;
          color: #94a3b8;
          text-align: center;
        }
      </style>
    </head>

    <body>

      <div class="header">
        <div class="logo-title">
          AL BAZZAM FACILITIES MANAGEMENT GROUP
        </div>

        <div class="subtitle">
          Commercial Operations & Field Engineer Work Orders Dossier • Abu Dhabi & Dubai, UAE
        </div>
      </div>

      <div class="meta-strip">

        <table style="margin: 0; width: 100%;">

          <tr>
            <td style="padding: 0; font-size: 13px;">
              <strong>Report Mode:</strong>
              ${mode === 'filtered' ? 'Filtered Criteria Subset' : 'Complete Master Registry'}
            </td>

            <td style="padding: 0; text-align: right; font-size: 13px;">
              <strong>Generated Date:</strong>
              ${dateFormatted} at ${timeFormatted}
            </td>
          </tr>

          <tr>
            <td style="padding: 4px 0 0 0; font-size: 13px;">
              <strong>Total Work Orders:</strong>
              ${jobsList.length} Orders
            </td>

            <td style="padding: 4px 0 0 0; text-align: right; font-size: 13px;">
              <strong>Enterprise Group:</strong>
              Al Bazzam Real Estate & Facilities
            </td>
          </tr>

        </table>

      </div>

      <table>

        <thead>
          <tr>
            <th style="width: 12%;">Job ID</th>
            <th style="width: 24%;">Work Order Title</th>
            <th style="width: 18%;">Site & Client</th>
            <th style="width: 10%; text-align: center;">Priority</th>
            <th style="width: 10%; text-align: center;">Status</th>
            <th style="width: 14%;">Assigned Crew</th>
            <th style="width: 12%;">Scheduled</th>
            <th style="width: 10%; text-align: right;">Budget</th>
          </tr>
        </thead>

        <tbody>
          ${rowsHtml}
        </tbody>

      </table>

      <div class="footer">
        Confidential Document • Al Bazzam Facilities Management LLC • Generated from Enterprise Web Portal
      </div>

    </body>
    </html>
  `;

  const blob = new Blob(['\ufeff', wordContent], {
    type: 'application/msword'
  });

  const url = URL.createObjectURL(blob);

  const downloadLink = document.createElement('a');

  document.body.appendChild(downloadLink);

  downloadLink.href = url;

  const dateStr = now.toISOString().split('T')[0];

  downloadLink.download = `AlBazzam_WorkOrders_${mode}_${dateStr}.doc`;

  downloadLink.click();

  document.body.removeChild(downloadLink);

  URL.revokeObjectURL(url);
};

/**
 * Export facilities work orders to Printable PDF Window
 */
export const exportFacilityJobsToPdf = (jobsList = [], mode = 'filtered') => {
  if (!jobsList || jobsList.length === 0) {
    showAppToast('No work orders available to export.');
    return;
  }

  const now = new Date();

  const dateFormatted = now.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric'
  });

  const printWindow = window.open('', '_blank', 'width=1100,height=850');

  if (!printWindow) {
    showAppToast('Popup blocked. Please allow popups to view and save printable PDF.');
    return;
  }

  const rowsHtml = jobsList.map((j, idx) => `
    <tr style="border-bottom: 1px solid #e2e8f0; font-size: 11px;">

      <td style="padding: 8px; font-weight: bold; color: #047857; font-family: monospace;">
        ${j.id || ''}
      </td>

      <td style="padding: 8px; font-weight: 600;">
        ${j.title || ''}
        <br/>
        <span style="font-size: 10px; color: #64748b;">
          ${j.category || ''}
        </span>
      </td>

      <td style="padding: 8px;">
        ${j.siteName || ''}
        <br/>
        <span style="font-size: 10px; color: #64748b;">
          ${j.clientName || ''}
        </span>
      </td>

      <td style="padding: 8px; text-align: center;">
        <span style="padding: 2px 6px; border-radius: 4px; font-weight: bold; ${j.priority === 'Emergency' || j.priority === 'Critical'
      ? 'background: #fee2e2; color: #991b1b;'
      : j.priority === 'Urgent'
        ? 'background: #fef3c7; color: #92400e;'
        : 'background: #e0f2fe; color: #075985;'
    }">
          ${j.priority}
        </span>
      </td>

      <td style="padding: 8px; text-align: center;">
        <span style="padding: 2px 6px; border-radius: 4px; font-weight: bold; ${j.status === 'Completed'
      ? 'background: #dcfce7; color: #166534;'
      : 'background: #f1f5f9; color: #334155;'
    }">
          ${j.status}
        </span>
      </td>

      <td style="padding: 8px;">
        ${j.leadEngineer || 'Assigned'}
      </td>

      <td style="padding: 8px; font-family: monospace;">
        ${j.scheduledDate || ''}
      </td>

      <td style="padding: 8px; text-align: right; font-family: monospace; font-weight: bold;">
        ${(j.estimatedCost || 0).toLocaleString()} AED
      </td>

    </tr>
  `).join('');

  printWindow.document.write(`
    <!DOCTYPE html>
    <html>

    <head>

      <title>Al Bazzam Facilities - Work Orders Report</title>

      <style>

        @page {
          size: landscape;
          margin: 12mm;
        }

        body {
          font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
          margin: 0;
          padding: 15px;
          color: #0f172a;
        }

        .report-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          border-bottom: 2px solid #059669;
          padding-bottom: 12px;
          margin-bottom: 16px;
        }

        .company-name {
          font-size: 18px;
          font-weight: 800;
          color: #064e3b;
        }

        .report-title {
          font-size: 14px;
          color: #059669;
          font-weight: bold;
          margin-top: 2px;
        }

        .meta-box {
          background: #f8fafc;
          border: 1px solid #e2e8f0;
          border-radius: 6px;
          padding: 10px 14px;
          font-size: 12px;
          margin-bottom: 16px;
          display: flex;
          justify-content: space-between;
        }

        table {
          width: 100%;
          border-collapse: collapse;
          text-align: left;
        }

        th {
          background: #064e3b;
          color: white;
          padding: 8px;
          font-size: 10px;
          text-transform: uppercase;
          letter-spacing: 0.5px;
        }

        .actions-bar {
          margin-bottom: 15px;
          display: flex;
          justify-content: flex-end;
          gap: 10px;
        }

        .btn-print {
          background: #059669;
          color: white;
          border: none;
          padding: 8px 16px;
          border-radius: 6px;
          font-weight: bold;
          cursor: pointer;
          font-size: 13px;
        }

        @media print {
          .actions-bar {
            display: none !important;
          }
        }

      </style>

    </head>

    <body>

      <div class="actions-bar">
        <button class="btn-print" onclick="window.print()">
          🖨️ Print / Save as PDF
        </button>
      </div>

      <div class="report-header">

        <div>

          <div class="company-name">
            AL BAZZAM FACILITIES MANAGEMENT GROUP
          </div>

          <div class="report-title">
            Work Orders & Field Engineering Operations Summary
          </div>

        </div>

        <div style="text-align: right; font-size: 12px; color: #64748b;">

          <div>
            <strong>Date:</strong> ${dateFormatted}
          </div>

          <div>
            <strong>Scope:</strong>
            ${mode === 'filtered' ? 'Filtered View' : 'All Work Orders'}
            (${jobsList.length} items)
          </div>

        </div>

      </div>

      <table>

        <thead>

          <tr>
            <th style="width: 12%;">Job ID</th>
            <th style="width: 25%;">Title & Category</th>
            <th style="width: 20%;">Site & Client</th>
            <th style="width: 10%; text-align: center;">Priority</th>
            <th style="width: 10%; text-align: center;">Status</th>
            <th style="width: 13%;">Lead Engineer</th>
            <th style="width: 10%;">Scheduled</th>
            <th style="width: 10%; text-align: right;">Budget</th>
          </tr>

        </thead>

        <tbody>
          ${rowsHtml}
        </tbody>

      </table>

    </body>

    </html>
  `);

  printWindow.document.close();
};

/**
 * Resolve a photo source into base64 for ExcelJS.
 */
async function resolvePhotoForExcelJS(src) {
  if (!src || typeof src !== 'string') return null;

  const parseDataUrl = (dataUrl) => {
    const match = dataUrl.match(
      /^data:image\/(png|jpeg|jpg|webp|gif);base64,(.+)$/i
    );

    if (!match) return null;

    let ext = match[1].toLowerCase();

    if (ext === 'jpg') ext = 'jpeg';

    if (ext !== 'png' && ext !== 'jpeg' && ext !== 'gif') {
      ext = 'jpeg';
    }

    return {
      base64: match[2],
      extension: ext
    };
  };

  if (src.startsWith('data:image/')) {
    return parseDataUrl(src);
  }

  if (src.startsWith('http://') || src.startsWith('https://')) {
    try {
      const resp = await fetch(src);

      if (!resp.ok) return null;

      const blob = await resp.blob();

      if (typeof FileReader !== 'undefined') {
        const dataUrl = await new Promise((resolve) => {
          const reader = new FileReader();

          reader.onloadend = () => resolve(reader.result);

          reader.onerror = () => resolve(null);

          reader.readAsDataURL(blob);
        });

        if (typeof dataUrl === 'string') {
          return parseDataUrl(dataUrl);
        }
      }
    } catch {
      return null;
    }
  }

  return null;
}

/**
 * Clone the uploaded workbook's template worksheet.
 * Cell styles, merged cells, dimensions and print settings are copied.
 */
function cloneSnagTemplateSheet(workbook, sourceSheet, sheetName) {
  const target = workbook.addWorksheet(sheetName, {
    properties: { ...sourceSheet.properties },
    pageSetup: { ...sourceSheet.pageSetup },
    views: sourceSheet.views.map((view) => ({ ...view }))
  });

  target.properties = { ...sourceSheet.properties };

  target.pageSetup = { ...sourceSheet.pageSetup };

  target.headerFooter = { ...sourceSheet.headerFooter };

  target.state = sourceSheet.state;

  sourceSheet.columns.forEach((column, index) => {
    target.getColumn(index + 1).width = column.width;

    target.getColumn(index + 1).hidden = column.hidden;

    target.getColumn(index + 1).outlineLevel = column.outlineLevel;

    if (column.style) {
      target.getColumn(index + 1).style = structuredClone(column.style);
    }
  });

  sourceSheet.eachRow({ includeEmpty: true }, (sourceRow, rowNumber) => {
    const targetRow = target.getRow(rowNumber);

    targetRow.height = sourceRow.height;

    targetRow.hidden = sourceRow.hidden;

    targetRow.outlineLevel = sourceRow.outlineLevel;

    for (let col = 1; col <= 20; col++) {
      const sourceCell = sourceRow.getCell(col);

      const targetCell = targetRow.getCell(col);

      if (sourceCell.value !== null && sourceCell.value !== undefined) {
        targetCell.value = sourceCell.value;
      }

      targetCell.style = structuredClone(sourceCell.style || {});
    }
  });

  sourceSheet.model.merges.forEach((range) => {
    target.mergeCells(range);
  });

  target.autoFilter = sourceSheet.autoFilter;

  target.freezePanes = sourceSheet.views?.[0]?.state === 'frozen'
    ? {
      xSplit: sourceSheet.views[0].xSplit || 0,
      ySplit: sourceSheet.views[0].ySplit || 0
    }
    : undefined;

  return target;
}

function getGeneratedByUserName(explicitName = '') {
  const clean = String(explicitName || '').trim();
  if (clean) return clean;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem('abc_current_user');
      if (raw) {
        const u = JSON.parse(raw);
        return String(u?.name || u?.fullName || u?.username || u?.email || '').trim();
      }
    }
  } catch { }
  return '';
}

function setTemplateLabel(cell, label, value) {
  const clean = String(value ?? '').trim();

  cell.value = clean ? `${label} ${clean}` : label;
}

function copyRowStyle(sourceRow, targetRow, columnCount = 20) {
  targetRow.height = sourceRow.height || 78;

  for (let col = 1; col <= columnCount; col++) {
    targetRow.getCell(col).style = structuredClone(
      sourceRow.getCell(col).style || {}
    );
  }
}

/**
 * Fill a worksheet copied from Building_Snag_Template.xlsx.
 * Do not assign new fonts, fills, borders, alignments or widths.
 */
async function fillExcelJSSnagSheet(ws, workbook, jobsForSheet, meta = {}) {
  const todayStr = new Date().toLocaleDateString('en-GB');

  const uniqueBuildings = [
    ...new Set(jobsForSheet.map((j) => j.building).filter(Boolean))
  ];

  const uniqueClusters = [
    ...new Set(jobsForSheet.map((j) => j.clusterName).filter(Boolean))
  ];

  const uniqueClients = [
    ...new Set(jobsForSheet.map((j) => j.clientName).filter(Boolean))
  ];

  const buildingLabel = meta.buildingName ||
    (
      uniqueBuildings.length === 1
        ? uniqueBuildings[0]
        : uniqueBuildings.length > 1
          ? 'Multiple Buildings'
          : ''
    );

  const locationLabel = meta.locationName ||
    (
      uniqueClusters.length === 1
        ? uniqueClusters[0]
        : uniqueClusters.length > 1
          ? 'Multiple Clusters'
          : ''
    );

  const managedByLabel = meta.managedBy || meta.clientName ||
    (
      uniqueClients.length === 1
        ? uniqueClients[0]
        : uniqueClients.length > 1
          ? 'All Clients'
          : ''
    );

  const firstJob = jobsForSheet[0] || {};

  const inspectionDate = firstJob.loggedDate ||
    (
      firstJob.createdAt
        ? new Date(firstJob.createdAt).toLocaleDateString('en-GB')
        : todayStr
    );

  // Apply Al Bazzam Logo Color Theme (Royal Blue #002B8C, Brand Green #009933, Soft Green/Blue tints)
  const titleRow = ws.getRow(1);
  for (let col = 1; col <= 20; col++) {
    const c = titleRow.getCell(col);
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF002B8C' } };
    c.font = { ...(c.font || {}), color: { argb: 'FFFFFFFF' }, bold: true };
  }

  for (const metaRowNum of [3, 4, 5]) {
    const mRow = ws.getRow(metaRowNum);
    for (let col = 1; col <= 20; col++) {
      const c = mRow.getCell(col);
      c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE9F7EE' } };
      c.font = { ...(c.font || {}), color: { argb: 'FF0F172A' } };
    }
  }

  const headerRow = ws.getRow(9);
  for (let col = 1; col <= 20; col++) {
    const c = headerRow.getCell(col);
    c.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: col <= 14 ? 'FF009933' : 'FF002B8C' }
    };
    c.font = { ...(c.font || {}), color: { argb: 'FFFFFFFF' }, bold: true };
  }

  // Update only text values; retain the template formatting.
  setTemplateLabel(
    ws.getCell('A3'),
    'Building / Project:',
    buildingLabel
  );

  setTemplateLabel(
    ws.getCell('F3'),
    'Location:',
    locationLabel
  );

  setTemplateLabel(
    ws.getCell('K3'),
    'Managed by:',
    managedByLabel || 'Relaam'
  );

  setTemplateLabel(
    ws.getCell('P3'),
    'Report date:',
    todayStr
  );

  setTemplateLabel(
    ws.getCell('A5'),
    'Inspection date:',
    inspectionDate
  );

  const preparedByName = getGeneratedByUserName(meta.preparedBy || meta.generatedBy);
  if (preparedByName) {
    try { ws.unMergeCells('A8:J8'); } catch (_) { }
    try { ws.unMergeCells('A8:T8'); } catch (_) { }
    ws.mergeCells('A8:J8');
    const prepCell = ws.getCell('A8');
    prepCell.value = `Prepared by: ${preparedByName}`;
    prepCell.font = { ...(prepCell.font || {}), color: { argb: 'FF002B8C' }, bold: true, size: 10 };
    prepCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEBF1FA' } };
  }

  // Sort jobs category-wise.
  const sortedJobs = [...jobsForSheet].sort((a, b) =>
    String(a.categoryName || 'General').localeCompare(
      String(b.categoryName || 'General')
    )
  );

  // Original template contains 50 preformatted rows (10–59).
  const dataRowsCount = Math.max(50, sortedJobs.length);

  const extraRows = dataRowsCount - 50;

  // Move the total row if more than 50 jobs are exported.
  if (extraRows > 0) {
    ws.unMergeCells('A60:I60');

    const rowsToInsert = Array.from(
      { length: extraRows },
      () => []
    );

    ws.insertRows(60, rowsToInsert, 'i');

    for (let r = 60; r < 60 + extraRows; r++) {
      copyRowStyle(ws.getRow(59), ws.getRow(r));
    }
  }

  const clampCellText = (value, maxLen = 32000) => {
    const str = String(value ?? '');

    return str.length > maxLen
      ? `${str.slice(0, maxLen - 3)}...`
      : str;
  };

  let totalCostSum = 0;

  for (let i = 0; i < dataRowsCount; i++) {
    const excelRowNum = 10 + i;

    const row = ws.getRow(excelRowNum);

    const job = sortedJobs[i];

    if (job) {
      const snagDate = job.loggedDate ||
        (
          job.createdAt
            ? new Date(job.createdAt).toLocaleDateString('en-GB')
            : ''
        );

      const qty = Number(job.quantity || 1);

      const unitRate = job.quotation
        ? Number(job.quotation.subtotal || 0) +
        Number(job.quotation.labourTotal || 0)
        : Number(job.unitRate || job.estimatedCost || 0);

      const rowCost = Math.round(qty * unitRate * 100) / 100;

      totalCostSum += rowCost;

      const slaDays = Number(
        job.priorityDays ||
        (
          ['Critical', 'Emergency', 'Urgent'].includes(job.priority)
            ? 3
            : 11
        )
      );

      let targetDateStr = '';

      if (job.createdAt) {
        const date = new Date(job.createdAt);

        date.setDate(date.getDate() + slaDays);

        targetDateStr = date.toLocaleDateString('en-GB');
      }

      const isClosed = [
        'CLOSED',
        'COMPLETED',
        'HANDOVER_COMPLETED'
      ].includes(String(job.status || '').toUpperCase());

      const closureDateStr = isClosed && job.updatedAt
        ? new Date(job.updatedAt).toLocaleDateString('en-GB')
        : '';

      const beforePhotos = Array.isArray(job.beforePhotos)
        ? job.beforePhotos
        : [];

      const afterPhotos = Array.isArray(job.afterPhotos)
        ? job.afterPhotos
        : [];

      const beforeImage = beforePhotos[0]
        ? await resolvePhotoForExcelJS(beforePhotos[0])
        : null;

      const afterImage = afterPhotos[0]
        ? await resolvePhotoForExcelJS(afterPhotos[0])
        : null;

      const beforeText = beforeImage
        ? ''
        : (
          beforePhotos[0] &&
            !String(beforePhotos[0]).startsWith('data:')
            ? clampCellText(beforePhotos[0], 500)
            : ''
        );

      const afterText = afterImage
        ? clampCellText(job.jobNo || job.id, 100)
        : clampCellText(
          `${job.jobNo || job.id || ''}${afterPhotos[0] &&
            !String(afterPhotos[0]).startsWith('data:')
            ? ` | ${afterPhotos[0]}`
            : ''
          }`,
          500
        );

      const remarks = [
        job.contractorNotes,
        Array.isArray(job.notes) && job.notes.length
          ? job.notes[job.notes.length - 1]
          : ''
      ].filter(Boolean).join(' • ');

      const values = [
        i + 1,
        clampCellText(snagDate, 50),
        clampCellText(job.categoryName || 'General Maintenance', 200),
        clampCellText(job.problemName || job.jobNo || '', 300),
        clampCellText(job.servicesDetail || job.problemName || '', 5000),
        qty,
        job.unit || 'Job',
        clampCellText(job.priority || 'Normal', 50),
        unitRate,
        {
          formula: `IF(COUNT(F${excelRowNum},I${excelRowNum})<2,"",ROUND(F${excelRowNum}*I${excelRowNum},2))`,
          result: rowCost
        },
        job.locationType === 'Common Area'
          ? 'Common Area'
          : 'Unit',
        clampCellText(job.clusterName || job.building || '', 200),
        clampCellText(
          `${job.building ? `${job.building} - ` : ''}${job.flatNumber || ''}`,
          200
        ),
        beforeText,
        isClosed
          ? 'Closed'
          : clampCellText(job.status || '', 50),
        clampCellText(
          job.engineerName || job.dear || 'Al Bazzam Team',
          200
        ),
        targetDateStr,
        closureDateStr,
        afterText,
        clampCellText(remarks, 5000)
      ];

      values.forEach((value, index) => {
        row.getCell(index + 1).value = value;
      });

      // Keep the template row height.
      row.height = 78;

      // Before photo: Column N.
      if (beforeImage) {
        const imageId = workbook.addImage({
          base64: beforeImage.base64,
          extension: beforeImage.extension
        });

        ws.addImage(imageId, {
          tl: {
            col: 13.15,
            row: excelRowNum - 0.82
          },
          ext: {
            width: 145,
            height: 88
          },
          editAs: 'oneCell'
        });
      }

      // After photo: Column S.
      if (afterImage) {
        const imageId = workbook.addImage({
          base64: afterImage.base64,
          extension: afterImage.extension
        });

        ws.addImage(imageId, {
          tl: {
            col: 18.15,
            row: excelRowNum - 0.82
          },
          ext: {
            width: 145,
            height: 88
          },
          editAs: 'oneCell'
        });
      }

    } else {
      // Preserve preformatted blank rows and formulas.
      row.getCell(1).value = i + 1;

      row.getCell(10).value = {
        formula: `IF(COUNT(F${excelRowNum},I${excelRowNum})<2,"",ROUND(F${excelRowNum}*I${excelRowNum},2))`,
        result: ''
      };
    }

    // Apply soft Royal Blue tint (from Al Bazzam logo) to odd S.N rows (1, 3, 5...) and normal shade to even S.N rows (2, 4, 6...).
    const snNumber = i + 1;
    const rowFill = snNumber % 2 === 1
      ? {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FFEBF1FA' }
      }
      : {
        type: 'pattern',
        pattern: 'none'
      };

    for (let col = 1; col <= 20; col++) {
      row.getCell(col).fill = rowFill;
    }
  }

  const lastDataRow = 9 + dataRowsCount;

  const totalRowNum = lastDataRow + 1;

  const totalRow = ws.getRow(totalRowNum);

  totalRow.getCell(1).value =
    'TOTAL RECTIFICATION COST (AED, excluding VAT)';

  totalRow.getCell(10).value = {
    formula: `SUM(J10:J${lastDataRow})`,
    result: totalCostSum
  };

  for (let col = 1; col <= 20; col++) {
    const c = totalRow.getCell(col);
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFDCFCE7' } };
    c.font = { ...(c.font || {}), color: { argb: 'FF002B8C' }, bold: true };
  }

  // Ensure the total-row merge is at the correct row.
  try {
    ws.unMergeCells(`A${totalRowNum}:I${totalRowNum}`);
  } catch (_) { }

  ws.mergeCells(`A${totalRowNum}:I${totalRowNum}`);

  // Preserve filter and frozen header behaviour.
  ws.autoFilter = `A9:T${lastDataRow}`;

  ws.views = [{
    state: 'frozen',
    ySplit: 9,
    topLeftCell: 'A10',
    activeCell: 'A10'
  }];

  return ws;
}

/**
 * Export completed or filtered facility jobs using the exact uploaded Excel template.
 *
 * REQUIRED TEMPLATE LOCATION:
 * public/templates/Building_Snag_Template.xlsx
 */
export const exportSnagReportToExcel = async (
  jobsList = [],
  options = {}
) => {
  const {
    onlyCompleted = true,
    filenamePrefix = 'AlBazzam_Snag_Report',
    managedBy = '',
    clientName = '',
    buildingName = '',
    locationName = '',
    templateUrl = '/templates/Building_Snag_Template.xlsx'
  } = options;

  const targetJobs = onlyCompleted
    ? jobsList.filter((job) =>
      [
        'CLOSED',
        'COMPLETED',
        'HANDOVER_COMPLETED'
      ].includes(String(job.status || '').toUpperCase())
    )
    : jobsList;

  if (!targetJobs || targetJobs.length === 0) {
    return {
      success: false,
      reason: onlyCompleted
        ? 'No completed/closed jobs found to export. Complete a job first or export all filtered jobs.'
        : 'No work orders available to export.'
    };
  }

  try {
    // Load original Excel template.
    const response = await fetch(templateUrl);

    if (!response.ok) {
      throw new Error(
        `Could not load Excel template (${response.status}). Place the file at public/templates/Building_Snag_Template.xlsx or pass templateUrl.`
      );
    }

    const templateBuffer = await response.arrayBuffer();

    const workbook = new ExcelJS.Workbook();

    await workbook.xlsx.load(templateBuffer);

    const templateSheet =
      workbook.getWorksheet('Snag Register') ||
      workbook.worksheets[0];

    if (!templateSheet) {
      throw new Error(
        'The uploaded template does not contain a worksheet.'
      );
    }

    workbook.creator = getGeneratedByUserName(options.preparedBy) || 'Al Bazzam Facilities Management';
    workbook.created = new Date();

    const sheetMeta = {
      managedBy,
      clientName,
      buildingName,
      locationName,
      preparedBy: getGeneratedByUserName(options.preparedBy)
    };

    // Group jobs by category.
    const groupedByCategory = targetJobs.reduce((acc, job) => {
      const category = (
        job.categoryName || 'General Maintenance'
      ).trim();

      if (!acc[category]) {
        acc[category] = [];
      }

      acc[category].push(job);

      return acc;
    }, {});

    // Clone category sheets from the original template.
    const categorySheets = [];

    const usedNames = new Set(['Snag Register']);

    for (const [categoryName, categoryJobs] of Object.entries(
      groupedByCategory
    )) {
      let safeName = categoryName
        .replace(/[:\\/?*\[\]]/g, '')
        .trim()
        .slice(0, 31) || 'Category';

      let suffix = 1;

      while (usedNames.has(safeName)) {
        const suffixText = ` (${suffix++})`;

        safeName = `${safeName.slice(
          0,
          31 - suffixText.length
        )}${suffixText}`;
      }

      usedNames.add(safeName);

      const sheet = cloneSnagTemplateSheet(
        workbook,
        templateSheet,
        safeName
      );

      categorySheets.push({
        sheet,
        jobs: categoryJobs
      });
    }

    // Fill master Snag Register.
    await fillExcelJSSnagSheet(
      templateSheet,
      workbook,
      targetJobs,
      sheetMeta
    );

    // Fill each category worksheet.
    for (const item of categorySheets) {
      await fillExcelJSSnagSheet(
        item.sheet,
        workbook,
        item.jobs,
        sheetMeta
      );
    }

    const now = new Date();

    const dateStr = now.toISOString().split('T')[0];

    const timeStr =
      `${String(now.getHours()).padStart(2, '0')}` +
      `${String(now.getMinutes()).padStart(2, '0')}`;

    const filename =
      `${filenamePrefix}_CategoryWise_${dateStr}_${timeStr}.xlsx`;

    // Generate Excel workbook.
    const buffer = await workbook.xlsx.writeBuffer();

    const blob = new Blob([buffer], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    });

    const url = URL.createObjectURL(blob);

    const link = document.createElement('a');

    link.href = url;

    link.download = filename;

    document.body.appendChild(link);

    link.click();

    document.body.removeChild(link);

    setTimeout(() => {
      URL.revokeObjectURL(url);
    }, 1000);

    return {
      success: true,
      filename,
      jobCount: targetJobs.length,
      categoryCount: Object.keys(groupedByCategory).length
    };

  } catch (error) {
    console.error(
      'Snag Report Excel export error:',
      error
    );

    return {
      success: false,
      reason: `Excel export failed: ${error?.message || 'Unknown error'}`
    };
  }
};

/**
 * Helper to extract plain text from an ExcelJS cell value (handles formulas, richText, dates).
 */
function extractCellText(val) {
  if (val === null || val === undefined) return '';
  if (val instanceof Date) return val.toLocaleDateString('en-GB');
  if (typeof val === 'object') {
    if (Array.isArray(val.richText)) {
      return val.richText.map((r) => r.text || '').join('').trim();
    }
    if ('result' in val && val.result !== undefined && val.result !== null) {
      return String(val.result).trim();
    }
    if ('text' in val && val.text !== undefined) {
      return String(val.text).trim();
    }
    if ('formula' in val) return '';
  }
  return String(val).trim();
}

/**
 * Strip a leading template label such as "Building / Project:" from header cells.
 */
function stripTemplateLabel(cellText, prefix) {
  const txt = String(cellText || '').trim();
  if (!txt) return '';
  if (txt.toLowerCase().startsWith(prefix.toLowerCase())) {
    return txt.slice(prefix.length).trim();
  }
  return txt;
}

/**
 * Convert raw image buffer (Uint8Array / ArrayBuffer) to a base64 Data URL (browser & Node safe).
 */
function bufferToDataUrl(rawBuffer, extension = 'png') {
  const bytes = rawBuffer instanceof Uint8Array
    ? rawBuffer
    : new Uint8Array(rawBuffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  const base64 = typeof btoa === 'function'
    ? btoa(binary)
    : Buffer.from(bytes).toString('base64');
  const ext = String(extension || 'png').toLowerCase() === 'jpg' ? 'jpeg' : String(extension || 'png').toLowerCase();
  return `data:image/${ext};base64,${base64}`;
}

/**
 * Parse an uploaded Snag Register / Building_Snag_Template Excel (.xlsx) file
 * into structured metadata + row items (including embedded Before & Closure photos).
 */
export const parseSnagExcelFile = async (arrayBuffer) => {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(arrayBuffer);

  const firstSheet = workbook.getWorksheet('Snag Register') || workbook.worksheets[0];
  if (!firstSheet) {
    throw new Error('Uploaded Excel file contains no worksheets.');
  }

  const meta = {
    buildingName: stripTemplateLabel(extractCellText(firstSheet.getCell('A3').value), 'Building / Project:'),
    locationName: stripTemplateLabel(extractCellText(firstSheet.getCell('F3').value), 'Location:'),
    managedBy: stripTemplateLabel(extractCellText(firstSheet.getCell('K3').value), 'Managed by:'),
    reportDate: stripTemplateLabel(extractCellText(firstSheet.getCell('P3').value), 'Report date:'),
    inspectionDate: stripTemplateLabel(extractCellText(firstSheet.getCell('A5').value), 'Inspection date:'),
  };

  const parsedRows = [];

  for (const ws of workbook.worksheets) {
    // Map embedded images on this worksheet by 1-based Excel row index
    const imagesByRow = {};
    const wsImages = typeof ws.getImages === 'function' ? ws.getImages() : [];
    for (const imgRef of wsImages) {
      try {
        const imgData = workbook.getImage(imgRef.imageId);
        if (!imgData?.buffer) continue;
        const tlRow = Math.floor(imgRef.range?.tl?.row ?? -1) + 1;
        const tlCol = imgRef.range?.tl?.col ?? 0;
        if (tlRow < 10) continue;
        const dataUrl = bufferToDataUrl(imgData.buffer, imgData.extension || 'png');
        if (!imagesByRow[tlRow]) imagesByRow[tlRow] = {};
        if (tlCol >= 15) {
          imagesByRow[tlRow].closurePhoto = dataUrl;
        } else {
          imagesByRow[tlRow].beforePhoto = dataUrl;
        }
      } catch (e) {
        console.warn('Could not extract embedded image from Excel:', e);
      }
    }

    const maxRow = ws.rowCount || 60;
    for (let r = 10; r <= maxRow; r++) {
      const row = ws.getRow(r);
      const colA = extractCellText(row.getCell(1).value);
      if (colA.toUpperCase().includes('TOTAL RECTIFICATION COST')) break;

      const snagDate = extractCellText(row.getCell(2).value);
      const category = extractCellText(row.getCell(3).value);
      const equipmentName = extractCellText(row.getCell(4).value);
      const description = extractCellText(row.getCell(5).value);
      const qtyRaw = extractCellText(row.getCell(6).value);
      const unit = extractCellText(row.getCell(7).value);
      const priority = extractCellText(row.getCell(8).value);
      const unitRateRaw = extractCellText(row.getCell(9).value);
      const floor = extractCellText(row.getCell(11).value);
      const location = extractCellText(row.getCell(12).value);
      const flatArea = extractCellText(row.getCell(13).value);
      const beforeText = extractCellText(row.getCell(14).value);
      const status = extractCellText(row.getCell(15).value);
      const responsibleParty = extractCellText(row.getCell(16).value);
      const targetDate = extractCellText(row.getCell(17).value);
      const closureDate = extractCellText(row.getCell(18).value);
      const closureText = extractCellText(row.getCell(19).value);
      const remarks = extractCellText(row.getCell(20).value);

      const rowImages = imagesByRow[r] || {};
      const hasContent = Boolean(
        snagDate || category || equipmentName || description ||
        beforeText || status || responsibleParty || closureText ||
        remarks || rowImages.beforePhoto || rowImages.closurePhoto
      );
      if (!hasContent) continue;

      parsedRows.push({
        id: `ht-${Date.now()}-${ws.id}-${r}`,
        sn: parsedRows.length + 1,
        snagDate: snagDate || new Date().toLocaleDateString('en-GB'),
        category: category || (ws.name !== 'Snag Register' ? ws.name : 'General Maintenance'),
        equipmentName,
        description,
        qty: Number(qtyRaw) || 1,
        unit: unit || 'Job',
        priority: priority || 'Normal',
        unitRate: Number(unitRateRaw) || 0,
        floor,
        location,
        flatArea,
        beforePhoto: rowImages.beforePhoto || (beforeText.startsWith('http') || beforeText.startsWith('data:') ? beforeText : ''),
        beforePhotoRef: !rowImages.beforePhoto ? beforeText : '',
        status: status || 'Open',
        responsibleParty,
        targetDate,
        closureDate,
        closurePhoto: rowImages.closurePhoto || (closureText.startsWith('http') || closureText.startsWith('data:') ? closureText : ''),
        closureRef: !rowImages.closurePhoto ? closureText : '',
        remarks
      });
    }
  }

  return { meta, rows: parsedRows };
};

/**
 * Export Handover or Takeover rows using the exact Building_Snag_Template.xlsx
 * (with odd S.N blue-shade #FFD9E1F2 across A-T, formulas, and embedded Before/Closure photos).
 */
export const exportHandoverTakeoverExcel = async (
  rows = [],
  meta = {},
  mode = 'handover'
) => {
  if (!rows || rows.length === 0) {
    return {
      success: false,
      reason: 'No snag rows available to export.'
    };
  }

  const mappedJobs = rows.map((row, idx) => ({
    id: row.closureRef || row.id || `HT-${idx + 1}`,
    jobNo: row.closureRef || `SN-${String(idx + 1).padStart(3, '0')}`,
    loggedDate: row.snagDate || new Date().toLocaleDateString('en-GB'),
    categoryName: row.category || 'General Maintenance',
    problemName: row.equipmentName || '',
    servicesDetail: row.description || '',
    quantity: Number(row.qty || 1),
    unit: row.unit || 'Job',
    priority: row.priority || 'Normal',
    unitRate: Number(row.unitRate || 0),
    estimatedCost: Number(row.unitRate || 0),
    locationType: String(row.floor || '').toLowerCase().includes('common') ? 'Common Area' : 'Unit',
    floor: row.floor || '',
    clusterName: row.location || meta.locationName || '',
    building: meta.buildingName || '',
    flatNumber: row.flatArea || '',
    beforePhotos: row.beforePhoto ? [row.beforePhoto] : [],
    afterPhotos: row.closurePhoto ? [row.closurePhoto] : [],
    status: row.status || 'Open',
    engineerName: row.responsibleParty || meta.managedBy || 'Al Bazzam Team',
    targetDateOverride: row.targetDate || '',
    closureDateOverride: row.closureDate || '',
    contractorNotes: row.remarks || '',
    clientName: meta.managedBy || meta.clientName || ''
  }));

  try {
    const templateUrl = meta.templateUrl || '/templates/Building_Snag_Template.xlsx';
    const response = await fetch(templateUrl);
    if (!response.ok) {
      throw new Error(`Could not load Excel template (${response.status}).`);
    }

    const templateBuffer = await response.arrayBuffer();
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(templateBuffer);

    const templateSheet =
      workbook.getWorksheet('Snag Register') || workbook.worksheets[0];
    if (!templateSheet) {
      throw new Error('The uploaded template does not contain a worksheet.');
    }

    workbook.creator = getGeneratedByUserName(meta.preparedBy) || 'Al Bazzam Facilities Management';
    workbook.created = new Date();

    const groupedByCategory = mappedJobs.reduce((acc, job) => {
      const cat = (job.categoryName || 'General Maintenance').trim();
      if (!acc[cat]) acc[cat] = [];
      acc[cat].push(job);
      return acc;
    }, {});

    const categorySheets = [];
    const usedNames = new Set(['Snag Register']);

    for (const [categoryName, categoryJobs] of Object.entries(groupedByCategory)) {
      let safeName = categoryName.replace(/[:\\/?*\[\]]/g, '').trim().slice(0, 31) || 'Category';
      let suffix = 1;
      while (usedNames.has(safeName)) {
        const tag = ` (${suffix++})`;
        safeName = `${categoryName.slice(0, 31 - tag.length)}${tag}`;
      }
      usedNames.add(safeName);
      const clonedSheet = cloneSnagTemplateSheet(workbook, templateSheet, safeName);
      categorySheets.push({ sheet: clonedSheet, jobs: categoryJobs });
    }

    workbook.removeWorksheet(templateSheet.id);

    for (const item of categorySheets) {
      await fillExcelJSSnagSheet(item.sheet, workbook, item.jobs, {
        buildingName: meta.buildingName || '',
        locationName: meta.locationName || '',
        managedBy: meta.managedBy || meta.clientName || 'Al Bazzam Facilities',
        clientName: meta.clientName || ''
      });

      // Apply exact floor / targetDate / closureDate overrides if provided in Handover/Takeover table
      item.jobs.forEach((job, idx) => {
        const row = item.sheet.getRow(10 + idx);
        if (job.floor) row.getCell(11).value = job.floor;
        if (job.flatNumber) row.getCell(13).value = job.flatNumber;
        if (job.targetDateOverride) row.getCell(17).value = job.targetDateOverride;
        if (job.closureDateOverride) row.getCell(18).value = job.closureDateOverride;
      });
    }

    const now = new Date();
    const dateStr = now.toISOString().split('T')[0];
    const timeStr = `${String(now.getHours()).padStart(2, '0')}${String(now.getMinutes()).padStart(2, '0')}`;
    const prefix = mode === 'takeover' ? 'AlBazzam_Takeover_Snag' : 'AlBazzam_Handover_Snag';
    const filename = `${prefix}_${dateStr}_${timeStr}.xlsx`;

    const buffer = await workbook.xlsx.writeBuffer();
    const blob = new Blob([buffer], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1000);

    return {
      success: true,
      filename,
      jobCount: mappedJobs.length,
      categoryCount: Object.keys(groupedByCategory).length
    };
  } catch (error) {
    console.error('Handover/Takeover Excel export error:', error);
    return {
      success: false,
      reason: `Excel export failed: ${error?.message || 'Unknown error'}`
    };
  }
};
