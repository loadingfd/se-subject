"""preserve personal tasks in legacy schema

Revision ID: a4fb6a825515
Revises: 5d122c959394
Create Date: 2027-01-01 14:55:02.134528

"""

from alembic import op

# revision identifiers, used by Alembic.
revision = "a4fb6a825515"
down_revision = "5d122c959394"
branch_labels = None
depends_on = None


def upgrade():
    # Personal tasks have no known teacher, roster or uploaded work.
    op.execute("CREATE SCHEMA taskflow_legacy")
    op.execute("ALTER TABLE public.courses SET SCHEMA taskflow_legacy")
    op.execute("ALTER TABLE public.assignments SET SCHEMA taskflow_legacy")


def downgrade():
    op.execute("ALTER TABLE taskflow_legacy.courses SET SCHEMA public")
    op.execute("ALTER TABLE taskflow_legacy.assignments SET SCHEMA public")
    op.execute("DROP SCHEMA taskflow_legacy")
