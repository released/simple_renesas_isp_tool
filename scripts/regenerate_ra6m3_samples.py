"""EASE-only explicit FSP generation for exact named, already-configured projects."""
import sys

loadModule("/FSP/Configuration")
workspace = org.eclipse.core.resources.ResourcesPlugin.getWorkspace()
for name in sys.argv[2:]:
    path = sys.argv[1].replace("\\", "/") + "/" + name
    description = workspace.loadProjectDescription(org.eclipse.core.runtime.Path(path + "/.project"))
    project = workspace.getRoot().getProject(name)
    if not project.exists():
        project.create(description, None)
    if not project.isOpen():
        project.open(None)
    config = openDDSCConfiguration(name)
    print("PROBLEMS=" + name + ":" + str(list(config.getProblems())), flush=True)
    config.generateProjectContent(None)
    print("GENERATED=" + name, flush=True)
