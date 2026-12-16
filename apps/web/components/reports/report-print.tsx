/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import type { ReactNode } from "react";
import { createPortal } from "react-dom";
import { observer } from "mobx-react";
import { useTranslation } from "@plane/i18n";
import type { IModule } from "@plane/types";
import { renderFormattedDate } from "@plane/utils";
// hooks
import { useWorkspace } from "@/hooks/store/use-workspace";
// local imports
import type { TWorkspaceReport } from "./report-data";
import { REPORT_DATE_FORMAT, deliveredOn, getModuleProgress, isModuleOverdue, isoDay } from "./report-data";

// Fixed light palette: the PDF must look the same whatever theme the viewer uses.
const PRINT_CSS = `
#workspace-report-print { display: none; }
@media print {
  @page { size: A4; margin: 12mm 12mm 14mm; }
  html, body { height: auto !important; overflow: visible !important; background: #fff !important; }
  body > *:not(#workspace-report-print) { display: none !important; }
  #workspace-report-print { display: block; color: #111827; font: 8.5pt/1.4 Inter, system-ui, sans-serif;
    -webkit-print-color-adjust: exact; print-color-adjust: exact; }
}
.wrp header { display: flex; justify-content: space-between; align-items: flex-end; gap: 12pt;
  border-bottom: 1.5pt solid #111827; padding-bottom: 6pt; margin-bottom: 10pt; }
.wrp .eyebrow { font-size: 7pt; letter-spacing: .08em; text-transform: uppercase; color: #6b7280; }
.wrp h1 { font-size: 15pt; font-weight: 600; margin: 1pt 0 0; }
.wrp .meta { text-align: right; color: #4b5563; font-size: 7.5pt; }
.wrp .kpis { display: grid; grid-template-columns: repeat(5, 1fr); border: 1px solid #e5e7eb; border-radius: 3pt; }
.wrp .kpi { padding: 5pt 8pt; border-left: 1px solid #e5e7eb; }
.wrp .kpi:first-child { border-left: 0; }
.wrp .kpi b { display: block; font-size: 15pt; font-weight: 600; font-variant-numeric: tabular-nums; }
.wrp .kpi span { color: #6b7280; font-size: 7pt; }
.wrp .danger { color: #dc2626; }
.wrp h2 { font-size: 9.5pt; font-weight: 600; margin: 12pt 0 3pt; break-after: avoid; }
.wrp h2 small { font-weight: 400; color: #6b7280; margin-left: 4pt; font-size: 8pt; }
.wrp table { width: 100%; border-collapse: collapse; table-layout: fixed; }
.wrp th { font-size: 7pt; font-weight: 500; color: #6b7280; text-align: left; padding: 3pt 4pt; border-bottom: 1px solid #d1d5db; }
.wrp td { padding: 3pt 4pt; border-bottom: 1px solid #eef0f3; vertical-align: middle; overflow: hidden;
  text-overflow: ellipsis; white-space: nowrap; }
.wrp td.name { white-space: normal; font-weight: 500; }
.wrp tr { break-inside: avoid; }
.wrp .num { text-align: right; font-variant-numeric: tabular-nums; }
.wrp .bar { display: flex; height: 6pt; gap: 1pt; }
.wrp .bar i, .wrp .legend i { display: inline-block; border-radius: 1pt; }
.wrp .legend { display: flex; gap: 8pt; font-weight: 400; white-space: nowrap; }
.wrp .legend i { width: 6pt; height: 6pt; margin-right: 3pt; vertical-align: -0.5pt; }
.wrp .progress { display: flex; align-items: center; gap: 4pt; }
.wrp .track { flex: 1; height: 4pt; background: #eef0f3; border-radius: 2pt; overflow: hidden; }
.wrp .track i { display: block; height: 100%; background: #3f76ff; }
.wrp .empty { color: #6b7280; padding: 3pt 4pt; }
.wrp footer { margin-top: 14pt; padding-top: 5pt; border-top: 1px solid #e5e7eb; color: #9ca3af; font-size: 7pt; }
`;
const COLORS = { delivered: "#16a34a", active: "#3f76ff", planned: "#cbd5e1" };

type Props = {
  report: TWorkspaceReport;
  periodRange: string;
  filters: string[];
  today: Date;
  projectName: (projectId: string) => string;
  leadName: (module: IModule) => string;
};

export const WorkspaceReportPrint = observer(function WorkspaceReportPrint({
  report,
  periodRange,
  filters,
  today,
  projectName,
  leadName,
}: Props) {
  const { t } = useTranslation();
  const { currentWorkspace } = useWorkspace();
  const todayIso = isoDay(today);
  const date = (value: string | null | undefined) => renderFormattedDate(value, REPORT_DATE_FORMAT) ?? "—";
  const max = Math.max(1, ...report.byProject.map((p) => p.active + p.delivered + p.planned));
  const pct = (n: number) => `${(n / max) * 100}%`;
  const k = (key: string) => t(`workspace_report.${key}`);

  return createPortal(
    <div id="workspace-report-print" className="wrp">
      <style>{PRINT_CSS}</style>
      <header>
        <div>
          <div className="eyebrow">
            {currentWorkspace?.name} · {k("eyebrow")}
          </div>
          <h1>{k("title")}</h1>
        </div>
        <div className="meta">
          <div>
            {k("period.label")}: {periodRange}
          </div>
          <div>
            {k("print.filters")}: {filters.length > 0 ? filters.join(", ") : k("print.no_filters")}
          </div>
          <div>{t("workspace_report.print.issued_at", { date: date(todayIso) })}</div>
        </div>
      </header>

      <div className="kpis">
        <Kpi value={report.delivered.length} label={k("kpi.delivered")} />
        <Kpi value={report.completedTasks} label={k("print.completed_tasks")} />
        <Kpi value={report.active.length} label={k("kpi.active")} />
        <Kpi value={report.overdueCount} label={k("kpi.overdue")} danger={report.overdueCount > 0} />
        <Kpi value={report.planned.length} label={k("kpi.planned")} />
      </div>

      <Block title={k("by_project.title")} count={report.byProject.length} empty={k("by_project.empty")}>
        <table>
          <thead>
            <tr>
              <th style={{ width: "22%" }}>{k("by_project.project")}</th>
              <th>
                <span className="legend">
                  <span>
                    <i style={{ background: COLORS.delivered }} />
                    {k("by_project.delivered")}
                  </span>
                  <span>
                    <i style={{ background: COLORS.active }} />
                    {k("by_project.active")}
                  </span>
                  <span>
                    <i style={{ background: COLORS.planned }} />
                    {k("by_project.planned")}
                  </span>
                </span>
              </th>
              <th className="num" style={{ width: "10%" }}>
                {k("by_project.delivered")}
              </th>
              <th className="num" style={{ width: "12%" }}>
                {k("by_project.active")}
              </th>
              <th className="num" style={{ width: "9%" }}>
                {k("by_project.planned")}
              </th>
              <th className="num" style={{ width: "10%" }}>
                {k("by_project.overdue")}
              </th>
            </tr>
          </thead>
          <tbody>
            {report.byProject.map((p) => (
              <tr key={p.projectId}>
                <td className="name">{projectName(p.projectId)}</td>
                <td>
                  <div className="bar">
                    <i style={{ width: pct(p.delivered), background: COLORS.delivered }} />
                    <i style={{ width: pct(p.active), background: COLORS.active }} />
                    <i style={{ width: pct(p.planned), background: COLORS.planned }} />
                  </div>
                </td>
                <td className="num">{p.delivered}</td>
                <td className="num">{p.active}</td>
                <td className="num">{p.planned}</td>
                <td className={p.overdue > 0 ? "num danger" : "num"}>{p.overdue}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Block>

      <Block title={k("active.title")} count={report.active.length} empty={k("active.empty")}>
        <table>
          <thead>
            <tr>
              <th>{k("columns.module")}</th>
              <th style={{ width: "13%" }}>{k("columns.project")}</th>
              <th style={{ width: "14%" }}>{k("columns.lead")}</th>
              <th style={{ width: "12%" }}>{k("columns.progress")}</th>
              <th className="num" style={{ width: "7%" }}>
                {k("columns.tasks")}
              </th>
              <th className="num" style={{ width: "9%" }}>
                {k("columns.due")}
              </th>
              <th style={{ width: "8%" }}>{k("columns.status")}</th>
            </tr>
          </thead>
          <tbody>
            {report.active.map((module) => {
              const progress = getModuleProgress(module);
              const overdue = isModuleOverdue(module, todayIso);
              return (
                <tr key={module.id}>
                  <td className="name">{module.name}</td>
                  <td>{projectName(module.project_id)}</td>
                  <td>{leadName(module)}</td>
                  <td>
                    <div className="progress">
                      <div className="track">
                        <i style={{ width: `${progress}%` }} />
                      </div>
                      <span className="num">{progress}%</span>
                    </div>
                  </td>
                  <td className="num">
                    {module.completed_issues}/{module.total_issues - module.cancelled_issues}
                  </td>
                  <td className={overdue ? "num danger" : "num"}>{date(module.target_date)}</td>
                  <td className={overdue ? "danger" : undefined}>
                    {overdue
                      ? k("badge.overdue")
                      : module.status === "paused"
                        ? k("badge.paused")
                        : k("print.on_track")}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Block>

      <Block title={k("delivered.title")} count={report.delivered.length} empty={k("delivered.empty")}>
        <table>
          <thead>
            <tr>
              <th>{k("columns.module")}</th>
              <th style={{ width: "18%" }}>{k("columns.project")}</th>
              <th style={{ width: "17%" }}>{k("columns.lead")}</th>
              <th className="num" style={{ width: "9%" }}>
                {k("columns.tasks")}
              </th>
              <th className="num" style={{ width: "13%" }}>
                {k("columns.delivered_on")}
              </th>
            </tr>
          </thead>
          <tbody>
            {report.delivered.map((module) => (
              <tr key={module.id}>
                <td className="name">{module.name}</td>
                <td>{projectName(module.project_id)}</td>
                <td>{leadName(module)}</td>
                <td className="num">{module.completed_issues}</td>
                <td className="num">{date(deliveredOn(module))}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Block>

      <Block title={k("planned.title")} count={report.planned.length} empty={k("planned.empty")}>
        <table>
          <thead>
            <tr>
              <th>{k("columns.module")}</th>
              <th style={{ width: "18%" }}>{k("columns.project")}</th>
              <th style={{ width: "17%" }}>{k("columns.lead")}</th>
              <th className="num" style={{ width: "11%" }}>
                {k("columns.start")}
              </th>
              <th className="num" style={{ width: "11%" }}>
                {k("columns.due")}
              </th>
            </tr>
          </thead>
          <tbody>
            {report.planned.map((module) => (
              <tr key={module.id}>
                <td className="name">{module.name}</td>
                <td>{projectName(module.project_id)}</td>
                <td>{leadName(module)}</td>
                <td className="num">{date(module.start_date)}</td>
                <td className={isModuleOverdue(module, todayIso) ? "num danger" : "num"}>{date(module.target_date)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Block>

      <footer>{k("print.footer")}</footer>
    </div>,
    document.body
  );
});

function Kpi({ value, label, danger }: { value: number; label: string; danger?: boolean }) {
  return (
    <div className="kpi">
      <b className={danger ? "danger" : undefined}>{value}</b>
      <span>{label}</span>
    </div>
  );
}

function Block({
  title,
  count,
  empty,
  children,
}: {
  title: string;
  count: number;
  empty: string;
  children: ReactNode;
}) {
  return (
    <section>
      <h2>
        {title}
        <small>{count}</small>
      </h2>
      {count === 0 ? <div className="empty">{empty}</div> : children}
    </section>
  );
}
