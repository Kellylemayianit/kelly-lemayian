import {run} from './openai.js';
// The chat uses NVIDIA's hosted models at build.nvidia.com. The key is the Worker secret NVIDIA_API_KEY.
// Three roles, each its own model name so you can mix free models:
//   text   (NVIDIA_MODEL)         the chat and reports. Required.
//   vision (NVIDIA_MODEL_VISION)  reading chart images. Not used yet; falls back to the text model.
//   fast   (NVIDIA_MODEL_FAST)    cheap classification and routing jobs. Not used yet; falls back to the text model.
const DEFAULT='nvidia/nemotron-3-super-120b-a12b';
export const modelFor=(env,role='text')=>(role==='vision'&&env.NVIDIA_MODEL_VISION)||(role==='fast'&&env.NVIDIA_MODEL_FAST)||env.NVIDIA_MODEL||DEFAULT;
export const selectLlm=(env,role='text')=>env.NVIDIA_API_KEY?{name:'nvidia',role,model:modelFor(env,role),key:env.NVIDIA_API_KEY,url:env.NVIDIA_URL||'https://integrate.api.nvidia.com/v1',run}:null;
export const describeLlm=env=>{const l=selectLlm(env);return l?{ready:true,provider:l.name,model:l.model,roles:{text:modelFor(env,'text'),vision:modelFor(env,'vision'),fast:modelFor(env,'fast')}}:{ready:false}};
export const NO_KEY='NVIDIA_API_KEY is not set on the Worker. Add it as a GitHub secret named exactly NVIDIA_API_KEY and check that .github/workflows/deploy.yml has the "Set the NVIDIA_API_KEY secret" step, or add it in Cloudflare under Workers, research-desk, Settings, Variables and Secrets (type Secret). Then redeploy.';
