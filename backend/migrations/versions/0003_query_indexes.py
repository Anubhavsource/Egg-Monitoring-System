"""Add indexes for farm-local analytics and collection queries."""
from alembic import op
from sqlalchemy import inspect
revision="0003_query_indexes"
down_revision="0002_frontend_contract"
branch_labels=None
depends_on=None
def upgrade():
 indexes={x["name"] for x in inspect(op.get_bind()).get_indexes("egg_events")}
 if "ix_egg_coop_detected" not in indexes:op.create_index("ix_egg_coop_detected","egg_events",["coop_id","detected_at"])
 if "ix_egg_batch" not in indexes:op.create_index("ix_egg_batch","egg_events",["batch_id"])
def downgrade():
 indexes={x["name"] for x in inspect(op.get_bind()).get_indexes("egg_events")}
 for name in ("ix_egg_batch","ix_egg_coop_detected"):
  if name in indexes:op.drop_index(name,table_name="egg_events")
