// Run only by the project owner in a trusted server environment. No public endpoint.
import { createClient } from '@supabase/supabase-js';
const id = process.argv[2];
if (!id || !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) {
  console.error('Usage: node scripts/bootstrap-admin.mjs AUTH_USER_UUID');process.exit(1);
}
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {console.error('Set NEXT_PUBLIC_SUPABASE_URL and server-only SUPABASE_SERVICE_ROLE_KEY securely.');process.exit(1);}
const client = createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
const {error} = await client.rpc('bootstrap_first_admin',{target_user_id:id});
if(error){console.error('Administrator was not created. Confirm the profile exists and no administrator has already been created.');process.exit(1);}
console.log('First administrator created. Sign in again and open /admin.');
