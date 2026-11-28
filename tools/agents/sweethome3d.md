TASK=sweethome3d. Read tools/agents/COMMON.md first and follow it.
Goal: Sweet Home 3D interoperability (SweetHome3D / SweetHome3DJS, GPL — implement the file format ourselves, don't copy
GPL code). Import .sh3d files (a ZIP with Home.xml plus model/texture entries; use fflate, installed) in the editor:
walls (with thickness/height/arcs), rooms (floor polygons, names), doors/windows (map to our openings), levels, and
furniture (map catalog IDs/names to our furniture types; import custom OBJ models as meshes when no match), creating a
new home in the collection. Also export our homes to .sh3d (walls/rooms/openings/furniture boxes) so the owner can open
them in Sweet Home 3D. Write unit tests with a small sample .sh3d you construct; verify an import renders in 3D and the
2D plan, no console errors.
