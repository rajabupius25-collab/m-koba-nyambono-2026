import writeXlsxFile, { type Row, type Sheet } from 'write-excel-file/browser';
import {
  calcMemberStats,
  fmtTSh,
  getMonthTarget,
  MONTH_LABEL,
  MONTH_SHORT,
  MONTHS,
  shortDateSw,
} from '../data/store';
import type { Member, MonthKey } from '../types';

const NAVY = '#0B1F3A';
const GOLD_BG = '#FDF6E3';
const LIGHT_ROW = '#F8FAFC';
const BORDER = '#CBD5E1';
const GREEN_TEXT = '#047857';
const ROSE_TEXT = '#BE123C';
const AMBER_TEXT = '#B45309';

function safeExcelText(value: string): string {
  const str = String(value ?? '');
  const trimmedStart = str.replace(/^[\s]+/, '');
  if (/^[=+\-@\t\r]/.test(str) || /^[=+\-@]/.test(trimmedStart)) {
    return `'${str}`;
  }
  return str;
}

function headerCell(label: string, align: 'left' | 'center' | 'right' = 'left') {
  return {
    type: String as StringConstructor,
    value: safeExcelText(label),
    fontWeight: 'bold' as const,
    textColor: '#FFFFFF',
    backgroundColor: NAVY,
    align,
    alignVertical: 'center' as const,
    borderColor: NAVY,
    borderStyle: 'thin' as const,
    height: 24,
  };
}

function titleRow(text: string, colSpan: number): Row {
  return [
    {
      type: String as StringConstructor,
      value: safeExcelText(text),
      fontWeight: 'bold',
      fontSize: 13,
      textColor: '#FFFFFF',
      backgroundColor: NAVY,
      align: 'center',
      alignVertical: 'center',
      columnSpan: colSpan,
      height: 28,
    },
  ];
}

function subtitleRow(text: string, colSpan: number): Row {
  return [
    {
      type: String as StringConstructor,
      value: safeExcelText(text),
      fontStyle: 'italic',
      fontSize: 10,
      textColor: NAVY,
      backgroundColor: GOLD_BG,
      align: 'center',
      alignVertical: 'center',
      columnSpan: colSpan,
      height: 20,
    },
  ];
}

export async function downloadMonthlyContributorsExcel(
  members: Member[],
  reportMonth: 'all' | MonthKey
): Promise<void> {
  const dateLabel = shortDateSw();

  if (reportMonth === 'all') {
    const colCount = 17;
    const summaryRows: Row[] = [
      titleRow('M-KOBA NYAMBONO (NYASECO) — RIPOTI KAMILI 2026/2027', colCount),
      subtitleRow(`Imetolewa tarehe: ${dateLabel} · Wanachama ${members.length}`, colCount),
      [],
      [
        headerCell('Member ID'),
        headerCell('Jina la Mwanachama'),
        ...MONTHS.map((k) => headerCell(MONTH_SHORT[k], 'right')),
        headerCell('Jumla Michango', 'right'),
        headerCell('Mkopo', 'right'),
        headerCell('Rejesho', 'right'),
        headerCell('Malimb.', 'right'),
        headerCell('Faini', 'right'),
        headerCell('Deni Lote', 'right'),
      ],
    ];

    let grandContrib = 0;
    let grandLoan = 0;
    let grandRepaid = 0;
    let grandArrears = 0;
    let grandFines = 0;
    let grandDebt = 0;

    members.forEach((m, idx) => {
      const st = calcMemberStats(m);
      const bg = idx % 2 === 1 ? LIGHT_ROW : undefined;
      grandContrib += st.totalContrib;
      grandLoan += Number(m.chukuliwa || 0);
      grandRepaid += Number(m.rejeshwa || 0);
      grandArrears += st.arrears;
      grandFines += st.fines;
      grandDebt += st.totalDebt;

      summaryRows.push([
        {
          type: String,
          value: safeExcelText(m.id),
          backgroundColor: bg,
          borderColor: BORDER,
          borderStyle: 'thin',
        },
        {
          type: String,
          value: safeExcelText(m.name),
          backgroundColor: bg,
          borderColor: BORDER,
          borderStyle: 'thin',
        },
        ...MONTHS.map((k) => ({
          type: Number as NumberConstructor,
          value: Number(m.months[k] || 0),
          format: '#,##0',
          align: 'right' as const,
          backgroundColor: bg,
          borderColor: BORDER,
          borderStyle: 'thin' as const,
        })),
        {
          type: Number,
          value: st.totalContrib,
          format: '#,##0',
          fontWeight: 'bold',
          textColor: GREEN_TEXT,
          align: 'right',
          backgroundColor: bg,
          borderColor: BORDER,
          borderStyle: 'thin',
        },
        {
          type: Number,
          value: Number(m.chukuliwa || 0),
          format: '#,##0',
          align: 'right',
          backgroundColor: bg,
          borderColor: BORDER,
          borderStyle: 'thin',
        },
        {
          type: Number,
          value: Number(m.rejeshwa || 0),
          format: '#,##0',
          align: 'right',
          backgroundColor: bg,
          borderColor: BORDER,
          borderStyle: 'thin',
        },
        {
          type: Number,
          value: st.arrears,
          format: '#,##0',
          align: 'right',
          backgroundColor: bg,
          borderColor: BORDER,
          borderStyle: 'thin',
        },
        {
          type: Number,
          value: st.fines,
          format: '#,##0',
          align: 'right',
          backgroundColor: bg,
          borderColor: BORDER,
          borderStyle: 'thin',
        },
        {
          type: Number,
          value: st.totalDebt,
          format: '#,##0',
          fontWeight: 'bold',
          textColor: st.totalDebt > 0 ? ROSE_TEXT : GREEN_TEXT,
          align: 'right',
          backgroundColor: bg,
          borderColor: BORDER,
          borderStyle: 'thin',
        },
      ]);
    });

    summaryRows.push([
      {
        type: String,
        value: 'JUMLA',
        fontWeight: 'bold',
        backgroundColor: GOLD_BG,
        borderColor: NAVY,
        borderStyle: 'thin',
        columnSpan: 2,
      },
      null,
      ...MONTHS.map((k) => ({
        type: Number as NumberConstructor,
        value: members.reduce((s, m) => s + Number(m.months[k] || 0), 0),
        format: '#,##0',
        fontWeight: 'bold' as const,
        align: 'right' as const,
        backgroundColor: GOLD_BG,
        borderColor: NAVY,
        borderStyle: 'thin' as const,
      })),
      {
        type: Number,
        value: grandContrib,
        format: '#,##0',
        fontWeight: 'bold',
        textColor: GREEN_TEXT,
        align: 'right',
        backgroundColor: GOLD_BG,
        borderColor: NAVY,
        borderStyle: 'thin',
      },
      {
        type: Number,
        value: grandLoan,
        format: '#,##0',
        fontWeight: 'bold',
        align: 'right',
        backgroundColor: GOLD_BG,
        borderColor: NAVY,
        borderStyle: 'thin',
      },
      {
        type: Number,
        value: grandRepaid,
        format: '#,##0',
        fontWeight: 'bold',
        align: 'right',
        backgroundColor: GOLD_BG,
        borderColor: NAVY,
        borderStyle: 'thin',
      },
      {
        type: Number,
        value: grandArrears,
        format: '#,##0',
        fontWeight: 'bold',
        align: 'right',
        backgroundColor: GOLD_BG,
        borderColor: NAVY,
        borderStyle: 'thin',
      },
      {
        type: Number,
        value: grandFines,
        format: '#,##0',
        fontWeight: 'bold',
        align: 'right',
        backgroundColor: GOLD_BG,
        borderColor: NAVY,
        borderStyle: 'thin',
      },
      {
        type: Number,
        value: grandDebt,
        format: '#,##0',
        fontWeight: 'bold',
        textColor: ROSE_TEXT,
        align: 'right',
        backgroundColor: GOLD_BG,
        borderColor: NAVY,
        borderStyle: 'thin',
      },
    ]);

    const monthlyRows: Row[] = [
      titleRow('MUHTASARI WA MICHANGO KWA MWEZI (2026/2027)', 4),
      subtitleRow(`Imetolewa tarehe: ${dateLabel}`, 4),
      [],
      [
        headerCell('Mwezi'),
        headerCell('Wachangiaji', 'center'),
        headerCell('Lengo (TSh)', 'right'),
        headerCell('Kilichokusanywa (TSh)', 'right'),
      ],
    ];

    MONTHS.forEach((k, idx) => {
      const bg = idx % 2 === 1 ? LIGHT_ROW : undefined;
      const count = members.filter((m) => Number(m.months[k] || 0) > 0).length;
      const sum = members.reduce((s, m) => s + Number(m.months[k] || 0), 0);
      const target = getMonthTarget(k) * members.length;
      monthlyRows.push([
        {
          type: String,
          value: safeExcelText(MONTH_LABEL[k]),
          backgroundColor: bg,
          borderColor: BORDER,
          borderStyle: 'thin',
        },
        {
          type: String,
          value: `${count} / ${members.length}`,
          align: 'center',
          backgroundColor: bg,
          borderColor: BORDER,
          borderStyle: 'thin',
        },
        {
          type: Number,
          value: target,
          format: '#,##0',
          align: 'right',
          backgroundColor: bg,
          borderColor: BORDER,
          borderStyle: 'thin',
        },
        {
          type: Number,
          value: sum,
          format: '#,##0',
          fontWeight: 'bold',
          textColor: GREEN_TEXT,
          align: 'right',
          backgroundColor: bg,
          borderColor: BORDER,
          borderStyle: 'thin',
        },
      ]);
    });

    const sheets: Sheet<Blob>[] = [
      {
        sheet: 'Ripoti Kamili',
        orientation: 'landscape',
        columns: [
          { width: 12 },
          { width: 28 },
          ...MONTHS.map(() => ({ width: 11 })),
          { width: 15 },
          { width: 12 },
          { width: 12 },
          { width: 12 },
          { width: 11 },
          { width: 14 },
        ],
        data: summaryRows,
      },
      {
        sheet: 'Muhtasari wa Miezi',
        columns: [{ width: 20 }, { width: 15 }, { width: 16 }, { width: 22 }],
        data: monthlyRows,
      },
    ];

    await writeXlsxFile(sheets).toFile('MKOBA_Nyambono_Ripoti_Kamili_2026_2027.xlsx');
    return;
  }

  // Specific month workbook: Sheet 1 = Waliochanga, Sheet 2 = Hawajachanga, Sheet 3 = Orodha Kamili
  const monthLabel = MONTH_LABEL[reportMonth];
  const target = getMonthTarget(reportMonth);
  const paidMembers = members.filter((m) => Number(m.months[reportMonth] || 0) > 0);
  const unpaidMembers = members.filter((m) => Number(m.months[reportMonth] || 0) <= 0);
  const totalPaid = paidMembers.reduce((s, m) => s + Number(m.months[reportMonth] || 0), 0);

  const paidRows: Row[] = [
    titleRow(`WALIOCHANGA — ${monthLabel.toUpperCase()}`, 5),
    subtitleRow(
      `M-KOBA Nyambono (NYASECO) · Imetolewa: ${dateLabel} · Wamechanga: ${paidMembers.length}/${members.length}`,
      5
    ),
    [],
    [
      headerCell('Na.', 'center'),
      headerCell('Member ID'),
      headerCell('Jina la Mwanachama'),
      headerCell('Kiasi Kilicholipwa (TSh)', 'right'),
      headerCell('Hali', 'center'),
    ],
  ];

  if (paidMembers.length > 0) {
    paidMembers.forEach((m, idx) => {
      const amount = Number(m.months[reportMonth] || 0);
      const isFull = amount >= target;
      const bg = idx % 2 === 1 ? LIGHT_ROW : undefined;
      paidRows.push([
        {
          type: Number,
          value: idx + 1,
          align: 'center',
          backgroundColor: bg,
          borderColor: BORDER,
          borderStyle: 'thin',
        },
        {
          type: String,
          value: safeExcelText(m.id),
          backgroundColor: bg,
          borderColor: BORDER,
          borderStyle: 'thin',
        },
        {
          type: String,
          value: safeExcelText(m.name),
          backgroundColor: bg,
          borderColor: BORDER,
          borderStyle: 'thin',
        },
        {
          type: Number,
          value: amount,
          format: '#,##0',
          fontWeight: 'bold',
          textColor: GREEN_TEXT,
          align: 'right',
          backgroundColor: bg,
          borderColor: BORDER,
          borderStyle: 'thin',
        },
        {
          type: String,
          value: isFull ? 'Amekamilisha' : 'Nusu',
          fontWeight: 'bold',
          textColor: isFull ? GREEN_TEXT : AMBER_TEXT,
          align: 'center',
          backgroundColor: bg,
          borderColor: BORDER,
          borderStyle: 'thin',
        },
      ]);
    });
  } else {
    paidRows.push([
      {
        type: String,
        value: `Hakuna mwanachama aliyerekodiwa kuchanga kwa ${monthLabel} bado.`,
        align: 'center',
        fontStyle: 'italic',
        columnSpan: 5,
        borderColor: BORDER,
        borderStyle: 'thin',
      },
    ]);
  }

  paidRows.push([
    {
      type: String,
      value: `JUMLA (${paidMembers.length} Wamechanga)`,
      fontWeight: 'bold',
      backgroundColor: GOLD_BG,
      borderColor: NAVY,
      borderStyle: 'thin',
      columnSpan: 3,
    },
    null,
    null,
    {
      type: Number,
      value: totalPaid,
      format: '#,##0',
      fontWeight: 'bold',
      textColor: GREEN_TEXT,
      align: 'right',
      backgroundColor: GOLD_BG,
      borderColor: NAVY,
      borderStyle: 'thin',
    },
    {
      type: String,
      value: `Lengo: ${fmtTSh(target)}`,
      align: 'center',
      backgroundColor: GOLD_BG,
      borderColor: NAVY,
      borderStyle: 'thin',
    },
  ]);

  const unpaidRows: Row[] = [
    titleRow(`AMBAO HAWAJACHANGA — ${monthLabel.toUpperCase()}`, 4),
    subtitleRow(
      `M-KOBA Nyambono (NYASECO) · Imetolewa: ${dateLabel} · Hawajachanga: ${unpaidMembers.length}/${members.length}`,
      4
    ),
    [],
    [
      headerCell('Na.', 'center'),
      headerCell('Member ID'),
      headerCell('Jina la Mwanachama'),
      headerCell('Kiasi Kinachotakiwa (TSh)', 'right'),
    ],
  ];

  if (unpaidMembers.length > 0) {
    unpaidMembers.forEach((m, idx) => {
      const bg = idx % 2 === 1 ? LIGHT_ROW : undefined;
      unpaidRows.push([
        {
          type: Number,
          value: idx + 1,
          align: 'center',
          backgroundColor: bg,
          borderColor: BORDER,
          borderStyle: 'thin',
        },
        {
          type: String,
          value: safeExcelText(m.id),
          backgroundColor: bg,
          borderColor: BORDER,
          borderStyle: 'thin',
        },
        {
          type: String,
          value: safeExcelText(m.name),
          backgroundColor: bg,
          borderColor: BORDER,
          borderStyle: 'thin',
        },
        {
          type: Number,
          value: target,
          format: '#,##0',
          textColor: ROSE_TEXT,
          align: 'right',
          backgroundColor: bg,
          borderColor: BORDER,
          borderStyle: 'thin',
        },
      ]);
    });
  } else {
    unpaidRows.push([
      {
        type: String,
        value: `Hongera! Wanachama wote ${members.length} wamekamilisha mchango wa mwezi huu.`,
        align: 'center',
        fontWeight: 'bold',
        textColor: GREEN_TEXT,
        columnSpan: 4,
      },
    ]);
  }

  const allMonthRows: Row[] = [
    titleRow(`ORODHA KAMILI — ${monthLabel.toUpperCase()}`, 5),
    subtitleRow(`M-KOBA Nyambono (NYASECO) · Jumla ya Michango: ${fmtTSh(totalPaid)}`, 5),
    [],
    [
      headerCell('Member ID'),
      headerCell('Jina la Mwanachama'),
      headerCell('Kilicholipwa (TSh)', 'right'),
      headerCell('Hali', 'center'),
      headerCell('Deni Lote (TSh)', 'right'),
    ],
  ];

  members.forEach((m, idx) => {
    const amount = Number(m.months[reportMonth] || 0);
    const st = calcMemberStats(m);
    const status = amount >= target ? 'Amekamilisha' : amount > 0 ? 'Nusu' : 'Hajachanga';
    const bg = idx % 2 === 1 ? LIGHT_ROW : undefined;
    allMonthRows.push([
      {
        type: String,
        value: safeExcelText(m.id),
        backgroundColor: bg,
        borderColor: BORDER,
        borderStyle: 'thin',
      },
      {
        type: String,
        value: safeExcelText(m.name),
        backgroundColor: bg,
        borderColor: BORDER,
        borderStyle: 'thin',
      },
      {
        type: Number,
        value: amount,
        format: '#,##0',
        fontWeight: amount > 0 ? 'bold' : undefined,
        textColor: amount > 0 ? GREEN_TEXT : ROSE_TEXT,
        align: 'right',
        backgroundColor: bg,
        borderColor: BORDER,
        borderStyle: 'thin',
      },
      {
        type: String,
        value: status,
        textColor:
          status === 'Amekamilisha'
            ? GREEN_TEXT
            : status === 'Nusu'
              ? AMBER_TEXT
              : ROSE_TEXT,
        align: 'center',
        backgroundColor: bg,
        borderColor: BORDER,
        borderStyle: 'thin',
      },
      {
        type: Number,
        value: st.totalDebt,
        format: '#,##0',
        align: 'right',
        backgroundColor: bg,
        borderColor: BORDER,
        borderStyle: 'thin',
      },
    ]);
  });

  const sheets: Sheet<Blob>[] = [
    {
      sheet: 'Waliochanga',
      columns: [
        { width: 6 },
        { width: 12 },
        { width: 32 },
        { width: 22 },
        { width: 16 },
      ],
      data: paidRows,
    },
    {
      sheet: 'Hawajachanga',
      columns: [{ width: 6 }, { width: 12 }, { width: 32 }, { width: 22 }],
      data: unpaidRows,
    },
    {
      sheet: 'Orodha Kamili',
      columns: [
        { width: 12 },
        { width: 32 },
        { width: 20 },
        { width: 16 },
        { width: 18 },
      ],
      data: allMonthRows,
    },
  ];

  await writeXlsxFile(sheets).toFile(
    `MKOBA_Nyambono_Waliochanga_${reportMonth}_2026_2027.xlsx`
  );
}

export function buildMonthlyContributorsWhatsAppText(
  members: Member[],
  reportMonth: 'all' | MonthKey
): string {
  if (reportMonth === 'all') {
    const totalAll = members.reduce((s, m) => s + calcMemberStats(m).totalContrib, 0);
    const lines = [
      'M-KOBA NYAMBONO (NYASECO) — 2026/2027',
      `Muhtasari wa Michango ya Kila Mwezi (${shortDateSw()})`,
      `Jumla Iliyokusanywa: ${fmtTSh(totalAll)}`,
      '',
      ...MONTHS.map((k) => {
        const count = members.filter((m) => Number(m.months[k] || 0) > 0).length;
        const sum = members.reduce((s, m) => s + Number(m.months[k] || 0), 0);
        return `• ${MONTH_SHORT[k]}: ${count}/${members.length} wamechanga (${fmtTSh(sum)})`;
      }),
    ];
    return lines.join('\n');
  }

  const label = MONTH_LABEL[reportMonth];
  const paid = members.filter((m) => Number(m.months[reportMonth] || 0) > 0);
  const totalPaid = paid.reduce((s, m) => s + Number(m.months[reportMonth] || 0), 0);

  const lines = [
    'M-KOBA NYAMBONO (NYASECO) — 2026/2027',
    `ORODHA YA WALIOCHANGA: ${label.toUpperCase()}`,
    `Tarehe: ${shortDateSw()}`,
    `Wamechanga: ${paid.length}/${members.length} | Jumla: ${fmtTSh(totalPaid)}`,
    '',
  ];

  if (paid.length === 0) {
    lines.push('Hakuna mchango uliorekodiwa kwa mwezi huu bado.');
  } else {
    paid.forEach((m, idx) => {
      const target = getMonthTarget(reportMonth);
      const amt = Number(m.months[reportMonth] || 0);
      const tag = amt >= target ? '✅' : '⏳ Nusu';
      lines.push(`${idx + 1}. ${m.name} (${m.id}) ${tag}`);
    });
  }

  return lines.join('\n');
}
