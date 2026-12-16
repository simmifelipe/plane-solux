/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { observer } from "mobx-react";
import { useParams } from "next/navigation";
import { useTranslation } from "@plane/i18n";
// components
import { PageHead } from "@/components/core/page-title";
import { WorkspaceReport } from "@/components/reports/workspace-report";
// hooks
import { useWorkspace } from "@/hooks/store/use-workspace";

function WorkspaceReportPage() {
  const { workspaceSlug } = useParams();
  const { t } = useTranslation();
  const { currentWorkspace } = useWorkspace();

  return (
    <>
      <PageHead title={currentWorkspace?.name ? `${currentWorkspace.name} - ${t("reports")}` : undefined} />
      <WorkspaceReport workspaceSlug={workspaceSlug.toString()} />
    </>
  );
}

export default observer(WorkspaceReportPage);
