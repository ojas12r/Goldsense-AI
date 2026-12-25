# Changelog

## 3.0

A rebuild. The hackathon version looked finished, but its answers did not come from the piece of gold.

1. **It offered a loan for nothing.** With no photo and no sound it still offered up to ₹82,500. Now every number must be measured or entered.
2. **Weight was guessed from a photo**, or copied from the customer. 1,000 g typed in gave an offer of ₹46.5 lakh. Now it comes from a scale.
3. **The sound score was made up.** Without a recording, the score was a fixed value picked by claimed karat. With one, a 1 kHz beep scored 80% genuine. Silence crashed the server.
4. **The models learned a formula.** 5,000 invented rows were labelled by a rule, then XGBoost learned the rule. No real gold was involved.
5. **A flagged piece could be pre-approved.** The rules and the model were never compared.
6. **The photo model is gone.** OpenRouter has had no provider for it since April 2026, so every photo fell back to fixed values without saying so.
7. **The gold price was fixed in the code** at ₹5,500 a gram, less than half of the price in December 2026. The loan cap was 75% for everyone, but RBI has used three caps since April 2026.
8. **"No data leaves localhost" was wrong.** Photos went to OpenRouter.

### Also in this version

- New landing page: one 3D scene that follows a bangle into the water. The demo runs in the browser.
- The 3D scene lowers its own quality on slow graphics chips, resolution last, and prepares everything before the first scroll.
- The scene is drawn at the screen's full resolution on laptops too. It was drawn smaller and stretched, which blurred the bangles and the edges of the name.
- Removed wav2vec2 and PyTorch (about 2 GB). It is a speech model and told us nothing about metal.
- Removed the dashboard, which kept customer names in the browser's storage.
- `python start.py` runs both halves on Windows, macOS and Linux.
