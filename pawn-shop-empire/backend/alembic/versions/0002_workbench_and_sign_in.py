"""workbench state of items, and Google/Apple sign-in

Only adds columns with defaults and one new table, so it is safe on a live database.

Revision ID: 0002
Revises: 0001
"""

import sqlalchemy as sa
from alembic import op

revision = '0002'
down_revision = '0001'
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column('player_inventory', sa.Column('ready_day', sa.Integer(), server_default='0', nullable=False))
    op.add_column('player_inventory', sa.Column('cleaned', sa.Boolean(), server_default='false', nullable=False))
    op.create_table('user_identities',
    sa.Column('provider', sa.String(length=16), nullable=False),
    sa.Column('subject_hash', sa.String(length=64), nullable=False),
    sa.Column('user_id', sa.UUID(), nullable=False),
    sa.Column('refresh_token', sa.Text(), server_default='', nullable=False, comment='Apple only, to withdraw access when the account is deleted'),
    sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.ForeignKeyConstraint(['user_id'], ['users.id'], ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('provider', 'subject_hash')
    )
    op.create_index('ix_user_identities_user_id', 'user_identities', ['user_id'], unique=False)


def downgrade() -> None:
    op.drop_index('ix_user_identities_user_id', table_name='user_identities')
    op.drop_table('user_identities')
    op.drop_column('player_inventory', 'cleaned')
    op.drop_column('player_inventory', 'ready_day')
