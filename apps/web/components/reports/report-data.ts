/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import type { IModule } from "@plane/types";

export const REPORT_DATE_FORMAT = "dd/MM/yyyy";

export type TReportPeriod = "month" | "quarter" | "year" | "all";

export type TProjectSummary = {
  projectId: string;
  active: number;
  delivered: number;
  planned: number;
  overdue: number;
};

export type TWorkspaceReport = {
  active: IModule[];
  delivered: IModule[];
  planned: IModule[];
  overdueCount: number;
  completedTasks: number;
  byProject: TProjectSummary[];
};

export type TReportFilters = { projectIds: string[]; leadIds: string[] };

/** Lead filter value for Demandas without a lead. */
export const NO_LEAD = "none";

const toDay = (value: string) => value.slice(0, 10);
export const isoDay = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

/** First day (YYYY-MM-DD) of the period that contains `today`; undefined means no lower bound. */
export const getPeriodStart = (period: TReportPeriod, today: Date): string | undefined => {
  const year = today.getFullYear();
  if (period === "month") return isoDay(new Date(year, today.getMonth(), 1));
  if (period === "quarter") return isoDay(new Date(year, Math.floor(today.getMonth() / 3) * 3, 1));
  if (period === "year") return isoDay(new Date(year, 0, 1));
  return undefined;
};

/** Share of a Demanda's Tarefas that are done; cancelled ones do not count. */
export const getModuleProgress = (module: IModule) => {
  const total = module.total_issues - module.cancelled_issues;
  return total > 0 ? Math.round((module.completed_issues / total) * 100) : 0;
};

export const isModuleOverdue = (module: IModule, todayIso: string) =>
  !!module.target_date &&
  module.status !== "completed" &&
  module.status !== "cancelled" &&
  toDay(module.target_date) < todayIso;

// A completed Demanda always gets an end date (see module form), so target_date is when it was delivered.
export const deliveredOn = (module: IModule) => toDay(module.target_date ?? module.updated_at);

/** Empty lists mean "no filter". */
export const filterModules = (modules: IModule[], { projectIds, leadIds }: TReportFilters) =>
  modules.filter(
    (module) =>
      (projectIds.length === 0 || projectIds.includes(module.project_id)) &&
      (leadIds.length === 0 || leadIds.includes(module.lead_id ?? NO_LEAD))
  );

export const buildWorkspaceReport = (modules: IModule[], period: TReportPeriod, today: Date): TWorkspaceReport => {
  const todayIso = isoDay(today);
  const periodStart = getPeriodStart(period, today);
  const report: TWorkspaceReport = {
    active: [],
    delivered: [],
    planned: [],
    overdueCount: 0,
    completedTasks: 0,
    byProject: [],
  };
  const projects = new Map<string, TProjectSummary>();
  const projectSummary = (projectId: string) => {
    let summary = projects.get(projectId);
    if (!summary) {
      summary = { projectId, active: 0, delivered: 0, planned: 0, overdue: 0 };
      projects.set(projectId, summary);
    }
    return summary;
  };

  for (const module of modules) {
    if (module.archived_at || module.status === "cancelled") continue;
    const summary = projectSummary(module.project_id);
    if (module.status === "completed") {
      if (!periodStart || deliveredOn(module) >= periodStart) {
        report.delivered.push(module);
        report.completedTasks += module.completed_issues;
        summary.delivered += 1;
      }
      continue;
    }
    if (isModuleOverdue(module, todayIso)) {
      report.overdueCount += 1;
      summary.overdue += 1;
    }
    if (module.status === "in-progress" || module.status === "paused") {
      report.active.push(module);
      summary.active += 1;
    } else {
      report.planned.push(module);
      summary.planned += 1;
    }
  }

  const byDate = (key: "target_date" | "start_date", fallback: string) => (a: IModule, b: IModule) =>
    (a[key] ?? fallback).localeCompare(b[key] ?? fallback);
  report.active.sort(byDate("target_date", "9999"));
  report.planned.sort(byDate("start_date", "9999"));
  report.delivered.sort((a, b) => deliveredOn(b).localeCompare(deliveredOn(a)));
  report.byProject = [...projects.values()]
    .filter((p) => p.active + p.delivered + p.planned > 0)
    // oxlint-disable-next-line unicorn/no-array-sort -- sorts the fresh array built above; the web lib has no toSorted
    .sort((a, b) => b.active + b.delivered + b.planned - (a.active + a.delivered + a.planned));
  return report;
};
