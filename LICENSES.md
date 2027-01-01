# Code by others

The cursor's materials, shapes and motion (`web/js/cursor.js`) follow **Glide**, https://github.com/fr4gout/glide, rewritten for a canvas.

MIT License

Copyright (c) 2026 fr4gout

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.

The Android app listens for its name with **Vosk**, https://github.com/alphacep/vosk-api, and its small Indian English model (`vosk-model-small-en-in-0.4`). Both are under the Apache License 2.0: https://www.apache.org/licenses/LICENSE-2.0. Vosk uses **JNA**, https://github.com/java-native-access/jna, also under the Apache License 2.0. The build adds the code, and the phone fetches the model when the wake word is first switched on. Neither is in this repository.

The Windows app contains two files from **Microsoft Edge WebView2**, https://www.nuget.org/packages/Microsoft.Web.WebView2, under the licence in that package. The build adds them.

Speech to text uses **Whisper** large v3 turbo by OpenAI, MIT License, run by Cloudflare Workers AI.

The free voices are **Kokoro-82M** by hexgrad, https://huggingface.co/hexgrad/Kokoro-82M, under the Apache License 2.0, in the ONNX version by onnx-community. The app fetches them from Hugging Face when someone presses "Get free voices" (97 MB). They are not in this repository. They are computer voices, not copies of any actor.

`web/voice/words-us.txt` and `words-gb.txt` are made from the dictionaries of **Misaki**, https://github.com/hexgrad/misaki, under the Apache License 2.0. They were reshaped by `scripts/voice-words.mjs`. `web/voice/ort*` is **ONNX Runtime Web** 1.31.1 by Microsoft, https://github.com/microsoft/onnxruntime, MIT License.

**Live facts** come from free public services that need no key: Open-Meteo, Wikipedia, Free Dictionary and Wiktionary, Frankfurter, CoinGecko, Nager.Date, Crossref, Hacker News and Open Library. Their names are shown with each answer.

The world of dots, the typeface and every icon are original drawings.
