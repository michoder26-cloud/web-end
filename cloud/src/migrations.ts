// The database's migrations, in order, built into the Worker so a site kept in a Durable Object can bring its own
// tables up to date (see site-data.ts). The tests check that this list has every file in migrations/.
import m0001 from '../migrations/0001_init.sql'
import m0002 from '../migrations/0002_fullstack.sql'
import m0003 from '../migrations/0003_orders.sql'
import m0004 from '../migrations/0004_catalog.sql'
import m0005 from '../migrations/0005_platform.sql'
import m0006 from '../migrations/0006_redirects.sql'
import m0007 from '../migrations/0007_move_checks.sql'
import m0008 from '../migrations/0008_move_sources.sql'
import m0009 from '../migrations/0009_order_email.sql'
import m0010 from '../migrations/0010_google_login.sql'
import m0011 from '../migrations/0011_staff_office.sql'
import m0012 from '../migrations/0012_automations.sql'
import m0013 from '../migrations/0013_schedules.sql'
import m0014 from '../migrations/0014_first_steps.sql'
import m0015 from '../migrations/0015_languages.sql'
import m0016 from '../migrations/0016_statistics.sql'
import m0017 from '../migrations/0017_newsletter.sql'
import m0018 from '../migrations/0018_order_idempotency.sql'
import m0019 from '../migrations/0019_webhook_outbox.sql'
import m0020 from '../migrations/0020_api_key_expiry.sql'
import m0021 from '../migrations/0021_card_order_expiry.sql'
import m0022 from '../migrations/0022_page_revisions.sql'
import m0023 from '../migrations/0023_owner_account.sql'
import m0024 from '../migrations/0024_field_indexes.sql'
import m0025 from '../migrations/0025_approvals.sql'
import m0026 from '../migrations/0026_app_plans.sql'
import m0027 from '../migrations/0027_backup_and_changes.sql'
import m0028 from '../migrations/0028_test_mode.sql'
import m0029 from '../migrations/0029_starter_privacy.sql'
import m0030 from '../migrations/0030_publish_interlock.sql'
import m0031 from '../migrations/0031_starter_guard.sql'
import m0032 from '../migrations/0032_react_pages.sql'
import m0034 from '../migrations/0034_code_projects.sql'

export const migrations: [string, string][] = [
  ['0001_init.sql', m0001],
  ['0002_fullstack.sql', m0002],
  ['0003_orders.sql', m0003],
  ['0004_catalog.sql', m0004],
  ['0005_platform.sql', m0005],
  ['0006_redirects.sql', m0006],
  ['0007_move_checks.sql', m0007],
  ['0008_move_sources.sql', m0008],
  ['0009_order_email.sql', m0009],
  ['0010_google_login.sql', m0010],
  ['0011_staff_office.sql', m0011],
  ['0012_automations.sql', m0012],
  ['0013_schedules.sql', m0013],
  ['0014_first_steps.sql', m0014],
  ['0015_languages.sql', m0015],
  ['0016_statistics.sql', m0016],
  ['0017_newsletter.sql', m0017],
  ['0018_order_idempotency.sql', m0018],
  ['0019_webhook_outbox.sql', m0019],
  ['0020_api_key_expiry.sql', m0020],
  ['0021_card_order_expiry.sql', m0021],
  ['0022_page_revisions.sql', m0022],
  ['0023_owner_account.sql', m0023],
  ['0024_field_indexes.sql', m0024],
  ['0025_approvals.sql', m0025],
  ['0026_app_plans.sql', m0026],
  ['0027_backup_and_changes.sql', m0027],
  ['0028_test_mode.sql', m0028],
  ['0029_starter_privacy.sql', m0029],
  ['0030_publish_interlock.sql', m0030],
  ['0031_starter_guard.sql', m0031],
  ['0032_react_pages.sql', m0032],
  ['0034_code_projects.sql', m0034],
]
