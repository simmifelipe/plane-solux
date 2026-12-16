/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useMemo, useState } from "react";
import type { ReactNode } from "react";
import { observer } from "mobx-react";
import Link from "next/link";
import useSWR from "swr";
import { Button } from "@makeplane/propel/components/button";
import { DownloadOutline } from "@makeplane/propel/icons";
import { useTranslation } from "@plane/i18n";
import { Loader } from "@plane/blocks/skeleton";
import { Select } from "@plane/blocks/select";
import type { IModule } from "@plane/types";
import { cn, renderFormattedDate } from "@plane/utils";
// hooks
import { useMember } from "@/hooks/store/use-member";
import { useModule } from "@/hooks/store/use-module";
import { useProject } from "@/hooks/store/use-project";
// local imports
import type { TProjectSummary, TReportPeriod } from "./report-data";
import {
  NO_LEAD,
  REPORT_DATE_FORMAT,
  buildWorkspaceReport,
  deliveredOn,
  filterModules,
  getModuleProgress,
  getPeriodStart,
  isModuleOverdue,
  isoDay,
} from "./report-data";
import { WorkspaceReportPrint } from "./report-print";

const PERIODS: TReportPeriod[] = ["month", "quarter", "year", "all"];
const MAIN_LIMIT = 12;
const SIDE_LIMIT = 6;

type TOption = { id: string; label: string };
type Props = { workspaceSlug: string };

export const WorkspaceReport = observer(function WorkspaceReport({ workspaceSlug }: Props) {
  const { t } = useTranslation();
  const { fetchWorkspaceModules } = useModule();
  const { getProjectById } = useProject();
  const { getUserDetails } = useMember();
  // filters
  const [period, setPeriod] = useState<TReportPeriod>("month");
  const [projectIds, setProjectIds] = useState<string[]>([]);
  const [leadIds, setLeadIds] = useState<string[]>([]);

  const { data: modules, isLoading } = useSWR(`WORKSPACE_REPORT_MODULES_${workspaceSlug}`, () =>
    fetchWorkspaceModules(workspaceSlug)
  );
  const today = useMemo(() => new Date(), []);
  const todayIso = isoDay(today);
  const report = useMemo(
    () => buildWorkspaceReport(filterModules(modules ?? [], { projectIds, leadIds }), period, today),
    [modules, projectIds, leadIds, period, today]
  );

  const projectName = (projectId: string) => getProjectById(projectId)?.name ?? "—";
  const leadName = (module: IModule) =>
    (module.lead_id && getUserDetails(module.lead_id)?.display_name) || t("workspace_report.no_lead");

  const projectOptions: TOption[] = [...new Set((modules ?? []).map((m) => m.project_id))]
    .map((id) => ({ id, label: projectName(id) }))
    // oxlint-disable-next-line unicorn/no-array-sort -- sorts a fresh array
    .sort((a, b) => a.label.localeCompare(b.label));
  const leadOptions: TOption[] = [
    ...[...new Set((modules ?? []).flatMap((m) => (m.lead_id ? [m.lead_id] : [])))]
      .map((id) => ({ id, label: getUserDetails(id)?.display_name ?? "—" }))
      // oxlint-disable-next-line unicorn/no-array-sort -- sorts a fresh array
      .sort((a, b) => a.label.localeCompare(b.label)),
    { id: NO_LEAD, label: t("workspace_report.no_lead") },
  ];
  const hasFilters = projectIds.length > 0 || leadIds.length > 0;
  const periodStart = getPeriodStart(period, today);
  const periodRange = periodStart
    ? t("workspace_report.period.range", {
        from: renderFormattedDate(periodStart, REPORT_DATE_FORMAT),
        to: renderFormattedDate(today, REPORT_DATE_FORMAT),
      })
    : t("workspace_report.period.all_time");
  const summarize = (selected: TOption[], placeholder: string) =>
    selected.length === 0
      ? placeholder
      : selected.length <= 2
        ? selected.map((o) => o.label).join(", ")
        : t("workspace_report.filters.selected", { count: selected.length });

  const handleExport = () => {
    // the browser suggests the document title as the PDF file name
    const previousTitle = document.title;
    document.title = `${t("workspace_report.print.file_name")} ${todayIso}`;
    window.addEventListener("afterprint", () => (document.title = previousTitle), { once: true });
    window.print();
  };

  return (
    <div className="flex h-full w-full flex-col overflow-hidden">
      <div className="flex flex-wrap items-center gap-2 border-b border-subtle bg-surface-1 px-page-x py-2">
        <div
          role="group"
          aria-label={t("workspace_report.period.label")}
          className="flex rounded-md border border-subtle bg-layer-1 p-0.5"
        >
          {PERIODS.map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={period === value}
              onClick={() => setPeriod(value)}
              className={cn(
                "rounded px-2.5 py-1 text-body-xs-medium text-secondary transition-colors hover:text-primary focus-visible:outline-2 focus-visible:outline-accent-strong",
                { "bg-surface-1 text-primary shadow-sm": period === value }
              )}
            >
              {t(`workspace_report.period.${value}`)}
            </button>
          ))}
        </div>
        <FilterSelect
          options={projectOptions}
          value={projectIds}
          onChange={setProjectIds}
          label={(selected) => summarize(selected, t("workspace_report.filters.all_projects"))}
          placeholder={t("workspace_report.filters.projects")}
        />
        <FilterSelect
          options={leadOptions}
          value={leadIds}
          onChange={setLeadIds}
          label={(selected) => summarize(selected, t("workspace_report.filters.all_leads"))}
          placeholder={t("workspace_report.filters.leads")}
        />
        {hasFilters && (
          <button
            type="button"
            onClick={() => {
              setProjectIds([]);
              setLeadIds([]);
            }}
            className="rounded px-2 py-1 text-body-xs-medium text-accent-primary hover:underline focus-visible:outline-2 focus-visible:outline-accent-strong"
          >
            {t("workspace_report.filters.clear")}
          </button>
        )}
        <span className="ml-auto text-body-xs-regular text-tertiary tabular-nums">{periodRange}</span>
        <Button
          variant="secondary"
          size="md"
          stretch="auto"
          icon={<DownloadOutline />}
          onClick={handleExport}
          disabled={!modules}
          label={t("workspace_report.export_pdf")}
        />
      </div>

      <div className="flex-1 overflow-y-auto vertical-scrollbar scrollbar-md">
        {isLoading || !modules ? (
          <Loader className="flex flex-col gap-4 px-page-x py-5">
            <Loader.Item height="72px" width="100%" />
            <Loader.Item height="320px" width="100%" />
          </Loader>
        ) : (
          <div className="flex flex-col gap-5 px-page-x py-5">
            <dl className="grid grid-cols-2 overflow-hidden rounded-lg border border-subtle md:grid-cols-4">
              <Metric
                label={t("workspace_report.kpi.delivered")}
                value={report.delivered.length}
                hint={t("workspace_report.kpi.delivered_hint", { count: report.completedTasks })}
              />
              <Metric
                label={t("workspace_report.kpi.active")}
                value={report.active.length}
                hint={t("workspace_report.kpi.active_hint", {
                  count: report.active.filter((m) => m.status === "paused").length,
                })}
              />
              <Metric
                label={t("workspace_report.kpi.overdue")}
                value={report.overdueCount}
                hint={t("workspace_report.kpi.overdue_hint")}
                danger={report.overdueCount > 0}
              />
              <Metric
                label={t("workspace_report.kpi.planned")}
                value={report.planned.length}
                hint={t("workspace_report.kpi.planned_hint")}
              />
            </dl>

            <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1fr)_380px]">
              <div className="flex min-w-0 flex-col gap-5">
                <Panel
                  title={t("workspace_report.active.title")}
                  count={report.active.length}
                  empty={t("workspace_report.active.empty")}
                >
                  <Collapsible items={report.active} limit={MAIN_LIMIT}>
                    {(items) => (
                      <table className="w-full table-fixed text-left">
                        <thead>
                          <tr className="text-body-xs-medium text-tertiary">
                            <th className="py-2 pl-4 font-medium">{t("workspace_report.columns.module")}</th>
                            <th className="hidden w-40 py-2 font-medium md:table-cell">
                              {t("workspace_report.columns.project")}
                            </th>
                            <th className="hidden w-36 py-2 font-medium lg:table-cell">
                              {t("workspace_report.columns.lead")}
                            </th>
                            <th className="w-36 py-2 font-medium">{t("workspace_report.columns.progress")}</th>
                            <th className="w-24 py-2 pr-4 text-right font-medium">
                              {t("workspace_report.columns.due")}
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-subtle border-t border-subtle text-body-xs-regular">
                          {items.map((module) => {
                            const progress = getModuleProgress(module);
                            const overdue = isModuleOverdue(module, todayIso);
                            return (
                              <tr key={module.id} className="hover:bg-layer-transparent-hover">
                                <td className="py-2 pr-3 pl-4">
                                  <div className="flex min-w-0 items-center gap-2">
                                    <ModuleLink module={module} workspaceSlug={workspaceSlug} />
                                    {overdue ? (
                                      <Badge tone="danger">{t("workspace_report.badge.overdue")}</Badge>
                                    ) : module.status === "paused" ? (
                                      <Badge>{t("workspace_report.badge.paused")}</Badge>
                                    ) : null}
                                  </div>
                                </td>
                                <td className="hidden truncate py-2 pr-3 text-secondary md:table-cell">
                                  {projectName(module.project_id)}
                                </td>
                                <td className="hidden truncate py-2 pr-3 text-secondary lg:table-cell">
                                  {leadName(module)}
                                </td>
                                <td className="py-2 pr-3">
                                  <div className="flex items-center gap-2">
                                    <div
                                      role="progressbar"
                                      aria-valuenow={progress}
                                      aria-valuemin={0}
                                      aria-valuemax={100}
                                      aria-label={t("workspace_report.progress_label", { name: module.name })}
                                      title={t("workspace_report.tasks_progress", {
                                        done: module.completed_issues,
                                        total: module.total_issues - module.cancelled_issues,
                                      })}
                                      className="h-1.5 flex-1 overflow-hidden rounded-full bg-layer-2"
                                    >
                                      <div
                                        className="h-full rounded-full bg-accent-primary"
                                        style={{ width: `${progress}%` }}
                                      />
                                    </div>
                                    <span className="w-9 text-right text-primary tabular-nums">{progress}%</span>
                                  </div>
                                </td>
                                <td
                                  className={cn("py-2 pr-4 text-right text-secondary tabular-nums", {
                                    "text-danger-primary": overdue,
                                  })}
                                >
                                  {renderFormattedDate(module.target_date, REPORT_DATE_FORMAT) ?? "—"}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    )}
                  </Collapsible>
                </Panel>

                <ProjectBreakdown rows={report.byProject} projectName={projectName} />
              </div>

              <div className="flex min-w-0 flex-col gap-5">
                <Panel
                  title={t("workspace_report.delivered.title")}
                  count={report.delivered.length}
                  empty={t("workspace_report.delivered.empty")}
                >
                  <Collapsible items={report.delivered} limit={SIDE_LIMIT}>
                    {(items) => (
                      <ul className="divide-y divide-subtle">
                        {items.map((module) => (
                          <SideRow
                            key={module.id}
                            module={module}
                            workspaceSlug={workspaceSlug}
                            meta={`${projectName(module.project_id)} · ${leadName(module)}`}
                            value={renderFormattedDate(deliveredOn(module), REPORT_DATE_FORMAT)}
                          />
                        ))}
                      </ul>
                    )}
                  </Collapsible>
                </Panel>

                <Panel
                  title={t("workspace_report.planned.title")}
                  count={report.planned.length}
                  empty={t("workspace_report.planned.empty")}
                >
                  <Collapsible items={report.planned} limit={SIDE_LIMIT}>
                    {(items) => (
                      <ul className="divide-y divide-subtle">
                        {items.map((module) => (
                          <SideRow
                            key={module.id}
                            module={module}
                            workspaceSlug={workspaceSlug}
                            meta={`${projectName(module.project_id)} · ${leadName(module)}`}
                            value={
                              module.start_date
                                ? t("workspace_report.starts", {
                                    date: renderFormattedDate(module.start_date, REPORT_DATE_FORMAT),
                                  })
                                : t("workspace_report.no_start")
                            }
                            danger={isModuleOverdue(module, todayIso)}
                          />
                        ))}
                      </ul>
                    )}
                  </Collapsible>
                </Panel>
              </div>
            </div>
          </div>
        )}
      </div>

      {modules && (
        <WorkspaceReportPrint
          report={report}
          periodRange={periodRange}
          filters={[
            ...projectOptions.filter((o) => projectIds.includes(o.id)).map((o) => o.label),
            ...leadOptions.filter((o) => leadIds.includes(o.id)).map((o) => o.label),
          ]}
          today={today}
          projectName={projectName}
          leadName={leadName}
        />
      )}
    </div>
  );
});

function FilterSelect({
  options,
  value,
  onChange,
  label,
  placeholder,
}: {
  options: TOption[];
  value: string[];
  onChange: (value: string[]) => void;
  label: (selected: TOption[]) => string;
  placeholder: string;
}) {
  return (
    <Select<TOption>
      multiple
      valueIds={value}
      onChange={onChange}
      getValues={() => options}
      getOptionValue={(o) => o.id}
      getOptionLabel={(o) => o.label}
      getOptionPlaceholder={(id) => ({ id, label: id })}
      placeholder={placeholder}
      pinSelected={false}
    >
      <Select.Trigger variant="select-md" isActive={value.length > 0} className="max-w-56">
        <Select.Value>{(selected) => <span className="truncate">{label(selected as TOption[])}</span>}</Select.Value>
      </Select.Trigger>
    </Select>
  );
}

function Metric({ label, value, hint, danger }: { label: string; value: number; hint: string; danger?: boolean }) {
  return (
    <div className="flex flex-col gap-0.5 border-subtle px-4 py-3 even:border-l md:border-l md:first:border-l-0 [&:nth-child(n+3)]:border-t md:[&:nth-child(n+3)]:border-t-0">
      <dt className="text-body-xs-medium text-secondary">{label}</dt>
      <dd className="flex items-baseline gap-2">
        <span className={cn("text-h4-semibold text-primary tabular-nums", { "text-danger-primary": danger })}>
          {value}
        </span>
        <span className="truncate text-body-xs-regular text-tertiary">{hint}</span>
      </dd>
    </div>
  );
}

function Panel({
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
    <section className="overflow-hidden rounded-lg border border-subtle bg-surface-1">
      <h2 className="flex items-baseline gap-2 border-b border-subtle px-4 py-2.5 text-body-sm-semibold text-primary">
        {title}
        <span className="text-body-xs-regular text-tertiary tabular-nums">{count}</span>
      </h2>
      {count === 0 ? <p className="px-4 py-4 text-body-xs-regular text-tertiary">{empty}</p> : children}
    </section>
  );
}

function Collapsible<T>({
  items,
  limit,
  children,
}: {
  items: T[];
  limit: number;
  children: (items: T[]) => ReactNode;
}) {
  const { t } = useTranslation();
  const [expanded, setExpanded] = useState(false);
  const hidden = items.length - limit;
  return (
    <>
      {children(expanded || hidden <= 0 ? items : items.slice(0, limit))}
      {hidden > 0 && (
        <button
          type="button"
          aria-expanded={expanded}
          onClick={() => setExpanded((v) => !v)}
          className="w-full border-t border-subtle px-4 py-2 text-left text-body-xs-medium text-accent-primary hover:bg-layer-transparent-hover focus-visible:outline-2 focus-visible:outline-accent-strong"
        >
          {expanded ? t("workspace_report.show_less") : t("workspace_report.show_all", { count: items.length })}
        </button>
      )}
    </>
  );
}

function ModuleLink({ module, workspaceSlug }: { module: IModule; workspaceSlug: string }) {
  return (
    <Link
      href={`/${workspaceSlug}/projects/${module.project_id}/modules/${module.id}`}
      className="truncate text-body-xs-medium text-primary hover:underline focus-visible:underline"
      title={module.name}
    >
      {module.name}
    </Link>
  );
}

function SideRow({
  module,
  workspaceSlug,
  meta,
  value,
  danger,
}: {
  module: IModule;
  workspaceSlug: string;
  meta: string;
  value?: string;
  danger?: boolean;
}) {
  return (
    <li className="flex items-center justify-between gap-3 px-4 py-2">
      <div className="flex min-w-0 flex-col">
        <ModuleLink module={module} workspaceSlug={workspaceSlug} />
        <span className="truncate text-body-xs-regular text-tertiary">{meta}</span>
      </div>
      <span
        className={cn("shrink-0 text-body-xs-regular text-secondary tabular-nums", { "text-danger-primary": danger })}
      >
        {value}
      </span>
    </li>
  );
}

function Badge({ tone, children }: { tone?: "danger"; children: ReactNode }) {
  return (
    <span
      className={cn("shrink-0 rounded-sm bg-layer-2 px-1.5 text-body-xs-medium text-secondary", {
        "bg-danger-subtle text-danger-primary": tone === "danger",
      })}
    >
      {children}
    </span>
  );
}

function ProjectBreakdown({
  rows,
  projectName,
}: {
  rows: TProjectSummary[];
  projectName: (projectId: string) => string;
}) {
  const { t } = useTranslation();
  const max = Math.max(1, ...rows.map((p) => p.active + p.delivered + p.planned));
  const width = (n: number) => `${(n / max) * 100}%`;

  return (
    <Panel
      title={t("workspace_report.by_project.title")}
      count={rows.length}
      empty={t("workspace_report.by_project.empty")}
    >
      <table className="w-full table-fixed text-left">
        <thead>
          <tr className="text-body-xs-medium text-tertiary">
            <th className="w-44 py-2 pl-4 font-medium">{t("workspace_report.by_project.project")}</th>
            <th className="hidden py-2 font-medium sm:table-cell">
              <span className="flex gap-3" aria-hidden="true">
                <Legend className="bg-success-primary" label={t("workspace_report.by_project.delivered")} />
                <Legend className="bg-accent-primary" label={t("workspace_report.by_project.active")} />
                <Legend className="bg-layer-3" label={t("workspace_report.by_project.planned")} />
              </span>
              <span className="sr-only">{t("workspace_report.by_project.distribution")}</span>
            </th>
            <th className="w-20 py-2 text-right font-medium">{t("workspace_report.by_project.delivered")}</th>
            <th className="w-24 py-2 text-right font-medium">{t("workspace_report.by_project.active")}</th>
            <th className="w-16 py-2 text-right font-medium">{t("workspace_report.by_project.planned")}</th>
            <th className="w-20 py-2 pr-4 text-right font-medium">{t("workspace_report.by_project.overdue")}</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-subtle border-t border-subtle text-body-xs-regular text-primary">
          {rows.map((p) => (
            <tr key={p.projectId}>
              <td className="truncate py-2 pl-4 text-body-xs-medium">{projectName(p.projectId)}</td>
              <td className="hidden py-2 pr-4 sm:table-cell" aria-hidden="true">
                <div className="flex h-2 w-full gap-0.5">
                  <div className="rounded-sm bg-success-primary" style={{ width: width(p.delivered) }} />
                  <div className="rounded-sm bg-accent-primary" style={{ width: width(p.active) }} />
                  <div className="rounded-sm bg-layer-3" style={{ width: width(p.planned) }} />
                </div>
              </td>
              <td className="py-2 text-right tabular-nums">{p.delivered}</td>
              <td className="py-2 text-right tabular-nums">{p.active}</td>
              <td className="py-2 text-right tabular-nums">{p.planned}</td>
              <td className={cn("py-2 pr-4 text-right tabular-nums", { "text-danger-primary": p.overdue > 0 })}>
                {p.overdue}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </Panel>
  );
}

function Legend({ className, label }: { className: string; label: string }) {
  return (
    <span className="flex items-center gap-1.5 font-normal">
      <span className={cn("size-2 rounded-sm", className)} />
      {label}
    </span>
  );
}
