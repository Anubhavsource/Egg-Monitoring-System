"""Add alert display fields and standardize coop demo defaults."""
from alembic import op
import sqlalchemy as sa
from sqlalchemy import inspect
revision="0002_frontend_contract"
down_revision="0001_initial_schema"
branch_labels=None
depends_on=None
def upgrade():
 cols={c["name"] for c in inspect(op.get_bind()).get_columns("alerts")}
 if "title" not in cols:op.add_column("alerts",sa.Column("title",sa.String(),nullable=False,server_default=""))
 if "metric_badge" not in cols:op.add_column("alerts",sa.Column("metric_badge",sa.String(),nullable=True))
 op.get_bind().execute(sa.text("UPDATE coops SET breed='Layer flock' WHERE breed IS NULL"))
def downgrade():
 cols={c["name"] for c in inspect(op.get_bind()).get_columns("alerts")}
 if "metric_badge" in cols:op.drop_column("alerts","metric_badge")
 if "title" in cols:op.drop_column("alerts","title")
