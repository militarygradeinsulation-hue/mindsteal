# Mindprint Code Face

An original Canvas/TypeScript binary-glyph avatar connected to the saved-person conversation. The procedural head deforms with generated dialogue state, blinking, gaze and approximate speech-driven mouth motion. The user can opt into rendering an existing saved photo as glyphs; the existing isolated portrait landmark runtime may improve eye/mouth alignment. If the photo is unavailable, blocked, or no single face aligns, the model remains available or the photo remains an unwarped glyph portrait. No recognition or identity matching.

Voice uses the browser's explicitly local speech synthesis voices, not clones of the subject. No microphone is captured. Auto voice is opt-in, limited to new completed simulated subject replies and disabled when the avatar is hidden. Speech is not a recording of the person. Expressions are generated presentation signals, not measurements of emotion, thoughts, morphology or character. The existing evidence-grounded dialogue remains the only source of conversation content; analyst and council replies do not feed the person avatar.

References considered: [Animated ASCII Portrait](https://github.com/aiwithaarzoo/animated-ASCII-portrait) and [Nobody](https://github.com/EddizEge/nobody). Implementation is original; no upstream code or models copied. Existing Mindprint portrait-fitting capability is reused when available.

Open a person → Ask MINDPRINT → Talk as person. Use the saved portrait switch, device voice selector, Speak reply, Auto voice and motion/size controls.
