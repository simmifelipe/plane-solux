# Solar: business rules for modules ("Demandas")

from datetime import datetime
from zoneinfo import ZoneInfo

from plane.db.models import Issue, Module
from plane.db.models.state import StateGroup

COMPLETED = "completed"

ERR_OPEN_TASKS = "Não é possível concluir a demanda: ainda há tarefas não concluídas."
ERR_COMPLETED_MODULE = (
    "Não é possível adicionar tarefas a uma demanda concluída. Volte a demanda para 'Em andamento' antes de adicionar."
)


def module_open_task_count(module_id):
    """Tasks of the module that are neither completed nor cancelled (archived/deleted/draft tasks are ignored)."""
    return (
        Issue.issue_objects.filter(issue_module__module_id=module_id, issue_module__deleted_at__isnull=True)
        .exclude(state__group__in=[StateGroup.COMPLETED.value, StateGroup.CANCELLED.value])
        .distinct()
        .count()
    )


def completion_blocked(module, new_status):
    """True when the request would move `module` into 'completed' while it still has open tasks."""
    if new_status != COMPLETED or module.status == COMPLETED:
        return False
    return module_open_task_count(module.id) > 0


def completed_modules(module_ids):
    """Subset of `module_ids` whose status is 'completed'."""
    if not module_ids:
        return []
    return list(Module.objects.filter(pk__in=module_ids, status=COMPLETED).values_list("id", flat=True))


def fill_completion_date(module, old_status, user_timezone=None):
    """When `module` has just become 'completed' and has no end date, set it to today (user's timezone).

    The end date never goes before the start date (a start date in the future is kept as the end date).
    Returns the date that was set, or None when nothing changed.
    """
    if module.status != COMPLETED or old_status == COMPLETED or module.target_date is not None:
        return None
    try:
        tz = ZoneInfo(user_timezone or "America/Sao_Paulo")
    except Exception:
        tz = ZoneInfo("America/Sao_Paulo")
    end_date = datetime.now(tz).date()
    if module.start_date and module.start_date > end_date:
        end_date = module.start_date
    Module.objects.filter(pk=module.pk).update(target_date=end_date)
    module.target_date = end_date
    return end_date
