"""Agent Studio backend."""
import os

# LiteLLM downloads its price list and its Anthropic beta-header list from GitHub, and its blog feed from docs.litellm.ai,
# when it is imported. Use the copies that ship inside the package instead, so starting the app contacts nobody.
# (setdefault: someone who wants the live lists can still set these to False before starting.)
for _name in ("LITELLM_LOCAL_MODEL_COST_MAP", "LITELLM_LOCAL_ANTHROPIC_BETA_HEADERS", "LITELLM_LOCAL_BLOG_POSTS"):
    os.environ.setdefault(_name, "True")
