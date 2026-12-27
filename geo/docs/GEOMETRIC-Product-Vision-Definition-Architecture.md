# GEOMETRIC
## Product Vision, Definition & Architecture

**Document status:** Initial product definition  
**Project identity:** Working title  
**Engine:** Godot 4  
**Primary language:** GDScript, with native extensions where justified  
**Physics:** Jolt Physics (subject to WebAssembly validation)  
**Platforms:** Linux, Windows, macOS, Web, Android, iOS PWA

---

# 1. Product Vision

## 1.1 The Concept

GEOMETRIC is a cross-platform, fully three-dimensional geometric physics playground combining creative construction, physical experimentation, and structured puzzle gameplay.

It brings together the immediate accessibility of block-placement puzzle games, the physical interaction and structural challenges of Jenga, and the freedom of a physics sandbox.

Players interact with a world of geometric objects made from different materials, each possessing physical characteristics that influence how objects behave, collide, stack, roll, balance, and break.

The experience is built around a simple premise:

**Build. Balance. Break. Play.**

The playground is the foundation. Multiple puzzle and challenge experiences are built upon the same geometry, physics, material, and interaction systems.

The game should be entertaining even when the player has no particular objective. Experimentation, discovery, construction, and destruction are all legitimate forms of play.

## 1.2 Design Philosophy

The product is guided by six principles.

1. **Everything is three-dimensional.** Objects have actual volume, geometry, orientation, and physical presence. Three-dimensionality is fundamental to gameplay, not merely a visual treatment.
2. **Everything is physical.** Objects have mass, density, friction, elasticity, and collision properties. Physical behavior should be meaningful and observable.
3. **Everything is interactive.** Players can manipulate, rotate, move, stack, connect, and otherwise experiment with the available objects.
4. **Everything is animated.** Interaction, selection, placement, collisions, destruction, menus, transitions, and feedback should feel fluid and responsive.
5. **Materials matter.** Materials are not simply cosmetic skins. Their physical properties influence gameplay.
6. **Play is accessible, depth is optional.** The basic interaction should be immediately understandable, while increasingly complex mechanics and challenges reward experimentation and mastery.

## 1.3 Visual Identity

The visual identity combines three complementary directions:

- Futuristic arcade aesthetics.
- Modern, colorful, playful presentation.
- Realistic mixed-material rendering.

The result should be a polished, contemporary 3D environment that feels simultaneously playful and physically convincing.

Visual characteristics include:

- Vibrant, carefully coordinated colors.
- Beveled and rounded geometric edges where appropriate.
- Physically based materials.
- Reflective metallic surfaces.
- Translucent and refractive glass.
- Natural wood and stone finishes.
- Rubber and other soft-material appearances.
- Atmospheric lighting and illuminated accents.
- Dynamic shadows and reflections.
- Spectacular particle and destruction effects.

The environment should support both colorful playful presentation and dramatic futuristic lighting without becoming visually overwhelming.

The visual quality should be scalable across desktop, mobile, and web hardware.

---

# 2. Product Definition

## 2.1 Product Structure

The product consists of three interconnected experiences.

### A. Playground

An unrestricted physics sandbox.

Players can:

- Select geometric objects from an object library.
- Place objects in a three-dimensional environment.
- Move and rotate objects.
- Stack and arrange structures.
- Experiment with different materials.
- Apply forces and interact with constructions.
- Drop, throw, roll, and launch objects.
- Observe collisions and structural failures.
- Destroy and rebuild structures.

There are no mandatory objectives or scoring requirements.

The playground should encourage experimentation and provide an immediately satisfying physical experience.

### B. Challenges

A collection of structured puzzle and game experiences using the shared physics and geometry systems.

Initial game modes:

**Blast**
- Three-dimensional geometric placement puzzle.
- Place compound shapes within a defined playing volume.
- Complete rows, columns, or planes according to the selected rules.
- Clear completed structures.
- Introduce increasingly complex spatial challenges.

**Tower**
- Jenga-inspired stacking and removal.
- Construct towers from rectangular beams and other shapes.
- Remove or reposition selected objects.
- Maintain structural stability.
- Reward precision and understanding of balance.

**Balance**
- Construct structures satisfying specific balance requirements.
- Work with different masses, shapes, and support arrangements.
- Achieve stability under defined conditions.

**Demolition**
- Strategically remove structural components.
- Trigger chain reactions and collapses.
- Achieve objectives using limited actions or resources.

**Bridge**
- Construct bridges and other spanning structures.
- Support specified loads.
- Work with limited building materials.
- Solve increasingly demanding structural challenges.

Additional modes can be introduced without changing the underlying architecture.

### C. Workshop

A creative environment for designing and experimenting.

Potential functionality:

- Create custom structures.
- Save and load constructions.
- Configure object properties.
- Experiment with physical materials.
- Design challenge scenarios.
- Configure starting conditions and objectives.
- Share user-created constructions and challenges.

The Workshop can evolve into a user-generated content system.

---

# 3. Geometry and Object System

## 3.1 Shape Library

The game must support a broad and extensible collection of geometric objects.

Initial shape families:

| Family | Shapes |
|---|---|
| Basic | Cube, cuboid, slab |
| Round | Cylinder, sphere, hemisphere |
| Angular | Wedge, triangular prism, pyramid |
| Structural | Beam, column, arch |
| Hollow | Ring, tube, hollow cylinder |
| Advanced | Custom polyhedra and compound shapes |

Shapes should support configurable dimensions and orientation.

The system must distinguish between visual geometry and physical collision geometry.

Complex visual objects may use simplified collision representations when appropriate.

## 3.2 Shape Definitions

Every object should be based on a reusable shape definition.

A shape definition contains:

- Unique identifier.
- Display name and description.
- Shape category.
- Geometric dimensions.
- Mesh or procedural geometry reference.
- Collision geometry reference.
- Default material.
- Mass or density parameters.
- Physical behavior parameters.
- Visual presentation settings.
- Permitted transformations.
- Placement restrictions.
- Optional special behaviors.

Shape definitions should be data-driven rather than hardcoded into individual game modes.

## 3.3 Compound Shapes

The system must support objects composed of multiple geometric components.

Compound shapes are important for:

- Complex building pieces.
- Interlocking structures.
- Custom Workshop objects.
- Future specialized puzzle pieces.

Collision geometry must remain manageable and performant.

---

# 4. Materials and Physical Properties

## 4.1 Initial Material Library

| Material | Physical characteristics |
|---|---|
| Wood | Moderate friction, solid structural behavior |
| Steel | High density, rigid, relatively low friction |
| Rubber | High friction, elastic, strong rebound |
| Glass | Transparent, brittle, breakable |
| Stone | Heavy, rigid, relatively low elasticity |
| Ceramic | Hard, brittle |
| Composite | Configurable structural properties |
| Energy | Special effects and gameplay properties |

These are starting material profiles, not necessarily fixed physical constants.

## 4.2 Material Definition

Material definitions should include:

- Visual shader and texture references.
- Base color.
- Metallic properties.
- Roughness.
- Transparency.
- Emission.
- Density.
- Friction.
- Restitution.
- Breaking thresholds.
- Optional sound and particle-effect references.

Visual and physical material properties should be independently configurable.

The same physical material may have multiple visual appearances, and the same visual appearance may be used with different physical characteristics.

## 4.3 Destruction

Breakable objects should support:

- Impact-based damage.
- Configurable breaking thresholds.
- Fragmentation.
- Particle effects.
- Sound effects.
- Secondary collision interactions.

Destruction must be configurable so that not every object breaks simply because it receives an impact.

---

# 5. Physics Architecture

## 5.1 Physics Engine

Jolt Physics is the preferred physics engine.

Its suitability for the project must be validated through an early technical proof of concept, particularly for WebAssembly deployment.

Godot's built-in Jolt integration and the Godot Jolt GDExtension should be evaluated.

A standalone Jolt WebAssembly integration is a fallback investigation if direct Godot integration proves impractical.

The project should not commit to maintaining multiple physics implementations without a demonstrated necessity.

## 5.2 Physics Requirements

The physics system must support:

- Rigid-body dynamics.
- Static and dynamic bodies.
- Collision detection.
- Continuous collision detection where necessary.
- Friction and restitution.
- Mass and density.
- Gravity.
- Angular and linear momentum.
- Constraints and joints.
- Object stacking.
- Structural collapse.
- Contact and collision events.
- Configurable simulation parameters.

## 5.3 Simulation Architecture

Physics must use a fixed simulation timestep independent of rendering frequency.

Rendering should interpolate physical states to provide smooth presentation.

Gameplay rules must not depend exclusively on unpredictable physics outcomes.

Puzzle placement, occupancy, scoring, and completion conditions should use deterministic logical representations where possible.

The architecture should support recording and reproducing challenge scenarios.

Cross-platform floating-point physics is not assumed to be bit-identical. Gameplay must remain fair even when small physical simulation differences occur.

## 5.4 Physics and Rendering Separation

Physics objects and visual objects must be separate conceptual systems.

A physical body should reference its visual representation rather than owning its complete rendering implementation.

This allows:

- Visual material changes without altering collision geometry.
- Different rendering quality levels.
- Simplified physics representations.
- Animation without corrupting simulation state.
- Reusable physical objects across game modes.

---

# 6. Technical Architecture

## 6.1 Engine

Godot 4 is the selected game engine.

The project will leverage Godot's scene system, resource system, rendering capabilities, input infrastructure, and export tooling.

GDScript is the default gameplay and application language.

Native extensions may be used for performance-critical functionality or integration with external libraries.

C++ and GDExtension should be introduced only when justified by measurable requirements.

## 6.2 Architectural Layers

The project should be divided into the following logical layers.

### Core Runtime

- Application lifecycle.
- Configuration.
- Global services.
- Resource management.
- Save and load.
- Event communication.

### Geometry

- Shape definitions.
- Procedural geometry.
- Mesh generation.
- Collision geometry.
- Compound shapes.
- Spatial transformations.

### Physics

- Physics backend.
- Rigid-body management.
- Collision handling.
- Constraints.
- Material properties.
- Simulation control.

### Materials

- Material definitions.
- Rendering resources.
- Physical properties.
- Surface effects.
- Destruction properties.

### Rendering and Presentation

- Cameras.
- Lighting.
- Environment management.
- Visual effects.
- Animation.
- Particle systems.
- Quality profiles.

### Interaction

- Object selection.
- Picking and dragging.
- Rotation and manipulation.
- Placement.
- Touch gestures.
- Mouse and gamepad input.

### Gameplay

- Game-mode management.
- Rules and objectives.
- Scoring.
- Progression.
- Challenges.
- Difficulty.

### Interface

- Main menus.
- Game-mode selection.
- Object library.
- Material selection.
- HUD.
- Workshop interface.
- Settings.

### Platform Services

- Input adaptation.
- Save locations.
- Screen and viewport handling.
- Audio configuration.
- Platform-specific capabilities.
- Export and packaging.

## 6.3 Proposed Project Organization

```text
geometric/
├── project.godot
├── assets/
│   ├── models/
│   ├── textures/
│   ├── materials/
│   ├── audio/
│   ├── fonts/
│   └── effects/
├── core/
│   ├── application/
│   ├── configuration/
│   ├── events/
│   ├── resources/
│   └── persistence/
├── systems/
│   ├── geometry/
│   ├── physics/
│   ├── materials/
│   ├── rendering/
│   ├── animation/
│   └── interaction/
├── gameplay/
│   ├── sandbox/
│   ├── blast/
│   ├── tower/
│   ├── balance/
│   ├── demolition/
│   └── bridge/
├── interface/
│   ├── menus/
│   ├── hud/
│   ├── inventory/
│   └── workshop/
├── platform/
│   ├── desktop/
│   ├── web/
│   ├── android/
│   └── ios-pwa/
├── scenes/
├── tests/
├── docs/
└── tools/
```

This is a proposed logical structure. Actual Godot scene and resource dependencies should be organized to avoid unnecessary coupling.

---

# 7. Cross-Platform Distribution

## 7.1 Target Platforms

All platforms are first-class distribution targets.

| Platform | Distribution |
|---|---|
| Linux | Standalone builds and storefronts |
| Windows | Standalone builds and storefronts |
| macOS | Native builds and storefronts |
| Web | Hosted browser application |
| Android | APK and optional application stores |
| iOS | Progressive Web Application |

The project should not require a centralized server or user account for ordinary gameplay.

## 7.2 Rendering Strategy

Godot rendering configurations must be evaluated against actual target hardware.

The web version requires particular attention because Godot's Compatibility renderer is the appropriate web export path.

Desktop and native mobile versions may use higher-quality rendering features where supported.

Visual quality should scale without changing gameplay mechanics.

## 7.3 WebAssembly Physics Validation

This is a critical architectural milestone.

The project must demonstrate that the selected Jolt integration can be compiled, exported, loaded, and executed in a browser.

Three implementation approaches will be evaluated:

**Approach A:** Godot's built-in Jolt integration compiled into a custom WebAssembly engine build.

**Approach B:** Godot Jolt GDExtension compiled for WebAssembly.

**Approach C:** Standalone Jolt WebAssembly module integrated through a JavaScript bridge.

Evaluation criteria:

- Successful Godot web export.
- Browser compatibility.
- Physics feature coverage.
- Collision stability.
- Simulation performance.
- Memory consumption.
- Mobile browser compatibility.
- Build complexity.
- Maintenance burden.
- Compatibility with future Godot releases.

The preferred solution is a single Jolt-based physics implementation across all platforms.

If this cannot be achieved reliably, alternative architectures must be documented and evaluated before accepting a dual-backend design.

---

# 8. Input and Interaction

The game must support mouse, keyboard, gamepad, and touch.

## Desktop

- Mouse picking and dragging.
- Keyboard shortcuts.
- Rotation controls.
- Camera movement.
- Optional gamepad support.

## Mobile and Web Touch

- Tap to select.
- Drag to move.
- Gesture-based rotation.
- Pinch to zoom.
- Camera orbit and pan.
- Context-sensitive interaction controls.

Interaction systems should be abstracted from individual input devices.

The same gameplay action should work regardless of whether it originates from a mouse, touch gesture, or gamepad.

Controls should be context-sensitive without becoming inconsistent between game modes.

---

# 9. Animation and Presentation

Animation is a fundamental part of the product.

Required animation categories include:

- Object selection and highlighting.
- Hovering and manipulation.
- Placement and settling.
- Collision feedback.
- Structural movement.
- Destruction and fragmentation.
- Particle effects.
- Combo and scoring feedback.
- Camera transitions.
- Menu transitions.
- Environmental effects.

Animation must complement physics rather than fight against it.

Physical objects should not be visually moved by unrelated animations while their physical bodies remain elsewhere.

Use animation systems that synchronize with or explicitly hand off control to the physics simulation.

---

# 10. Audio

Sound should reinforce physical interactions.

Initial sound categories:

- Object selection.
- Placement.
- Wood impacts.
- Metallic impacts.
- Glass impacts and breakage.
- Rolling.
- Sliding.
- Structural creaking.
- Collapses.
- Destruction.
- Puzzle completion.
- Combo feedback.
- Interface interaction.

Material-specific sound behavior should be supported.

Audio should be layered and responsive, with variation to prevent repetitive interactions from sounding mechanical.

---

# 11. Persistence and Progression

The game should work entirely offline.

Local persistence should support:

- Settings.
- Player preferences.
- Game progression.
- Challenge completion.
- Scores.
- Saved sandbox constructions.
- Workshop projects.
- Custom challenge definitions.

The save format should be versioned and independent of transient runtime objects.

Cross-platform save compatibility should be considered from the beginning.

Online accounts, cloud synchronization, leaderboards, and user-generated content distribution are optional future capabilities, not prerequisites.

---

# 12. Development Strategy

Development should proceed in independently testable milestones.

## Phase 0 — Technical Feasibility

- Establish Godot version.
- Verify desktop and web export environments.
- Test Godot Jolt integration.
- Investigate Jolt WebAssembly support.
- Build a minimal browser physics demonstration.
- Benchmark native and browser performance.
- Validate Android and iOS PWA constraints.

**Exit criterion:** A documented and tested physics architecture that supports the intended distribution targets.

## Phase 1 — Core Physics Playground

- Establish project foundation.
- Implement geometry definitions.
- Implement material definitions.
- Implement object generation.
- Implement physics integration.
- Implement object manipulation.
- Implement camera controls.
- Implement basic presentation.

**Exit criterion:** Players can build, manipulate, stack, and destroy mixed geometric structures.

## Phase 2 — Visual and Interaction Systems

- Finalize visual identity.
- Implement PBR materials.
- Add dynamic lighting.
- Add particles and effects.
- Implement animation systems.
- Add sound.
- Implement responsive desktop and touch interfaces.

**Exit criterion:** A polished and enjoyable standalone sandbox.

## Phase 3 — Gameplay Framework

- Implement game-mode management.
- Establish shared scoring infrastructure.
- Implement objectives and challenges.
- Implement progression and difficulty.
- Add puzzle-state management.

**Exit criterion:** Multiple game modes can operate independently using shared runtime systems.

## Phase 4 — Initial Game Modes

Develop:

1. Blast.
2. Tower.
3. Balance.
4. Demolition.
5. Bridge.

Each mode should be independently testable and extensible.

## Phase 5 — Workshop

- Custom construction.
- Save and load.
- Shape and material configuration.
- Challenge authoring.
- Scenario persistence.

## Phase 6 — Platform Release

- Linux.
- Windows.
- macOS.
- Web/PWA.
- Android.
- iOS PWA.

Validate each distribution target with actual hardware and browser testing.

---

# 13. Quality Requirements

The project should maintain the following standards:

- Consistent gameplay across supported platforms.
- Responsive controls.
- Stable physics simulation.
- Predictable puzzle rules.
- No mandatory network dependency.
- No mandatory accounts.
- No mandatory paid services.
- Graceful performance scaling.
- Efficient asset management.
- Maintainable architecture.
- Versioned data formats.
- Automated testing where practical.

Performance targets must be established through actual benchmarks rather than assumed hardware capabilities.

---

# 14. Architectural Decisions and Open Questions

The following decisions remain open:

1. Exact Godot 4 release version.
2. Final Jolt integration method.
3. WebAssembly physics architecture.
4. Renderer configuration and quality profiles.
5. Destruction and fragmentation implementation.
6. Structural stability and breakage model.
7. Procedural versus authored shape assets.
8. Workshop sharing and user-generated content strategy.
9. Final game title and branding.

These decisions should be recorded as architecture decisions with rationale and consequences.

## Guiding Architectural Rule

The project should be built around reusable systems, not individual game modes.

Geometry, physics, materials, rendering, interaction, animation, and persistence belong to the shared foundation.

Game modes define rules and objectives, not their own versions of the underlying world.

---

# 15. Product North Star

GEOMETRIC should feel like an extraordinarily entertaining physical toy box.

Players should be able to spend five minutes solving a puzzle, an hour constructing an elaborate tower, or an afternoon experimenting with the interaction of different shapes and materials.

It should be visually spectacular without sacrificing usability, physically convincing without sacrificing playability, and accessible across platforms without becoming a collection of compromised ports.

**The objective is not simply to make another block puzzle. It is to create a reusable three-dimensional physics playground capable of supporting an entire family of games.**
