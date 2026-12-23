Option Explicit
Dim fs, sh, root
Set fs = CreateObject("Scripting.FileSystemObject")
Set sh = CreateObject("WScript.Shell")
root = fs.GetParentFolderName(WScript.ScriptFullName)
Function Quoted(s)
  Quoted = Chr(34) & s & Chr(34)
End Function
Function FindNode()
  Dim proc, line, base, folder, subfolder, candidate
  FindNode = ""
  On Error Resume Next
  Set proc = sh.Exec("cmd.exe /d /c where node.exe")
  If Err.Number = 0 Then
    If Not proc.StdOut.AtEndOfStream Then
      line = Trim(proc.StdOut.ReadLine)
      If fs.FileExists(line) Then FindNode = line
    End If
  End If
  Err.Clear
  On Error GoTo 0
  If FindNode <> "" Then Exit Function
  candidate = sh.ExpandEnvironmentStrings("%ProgramFiles%") & "\nodejs\node.exe"
  If fs.FileExists(candidate) Then
    FindNode = candidate
    Exit Function
  End If
  base = sh.ExpandEnvironmentStrings("%LOCALAPPDATA%") & "\BOMBLINK-tools"
  If fs.FolderExists(base) Then
    For Each folder In fs.GetFolder(base).SubFolders
      If LCase(Left(folder.Name, 10)) = "full-node-" Then
        For Each subfolder In folder.SubFolders
          candidate = subfolder.Path & "\node.exe"
          If fs.FileExists(candidate) Then
            FindNode = candidate
            Exit Function
          End If
        Next
      End If
    Next
  End If
End Function
Function RunManager(action, openPage, quiet)
  Dim node, cmd, result
  node = FindNode()
  If node = "" Then
    If Not quiet Then MsgBox "Node.js 20 or later is required. Install Node.js and try again.", vbExclamation, "BOMBLINK"
    RunManager = 1
    Exit Function
  End If
  cmd = Quoted(node) & " " & Quoted(root & "\desktop\manager.mjs") & " " & action
  If openPage Then cmd = cmd & " --open"
  sh.CurrentDirectory = root
  result = sh.Run(cmd, 0, True)
  If result = 1 And Not quiet Then MsgBox "Server action failed. Check %LOCALAPPDATA%\BOMBLINK\multiplayer\launcher.log and server.log.", vbExclamation, "BOMBLINK"
  RunManager = result
End Function
Sub StartGame(quiet)
  Dim result
  result = RunManager("start", Not quiet, quiet)
End Sub
Sub StopGame()
  Dim result
  result = RunManager("stop", False, False)
  If result = 0 Then MsgBox "BOMBLINK server stopped.", vbInformation, "BOMBLINK"
End Sub
Sub ShowStatus()
  Dim result
  result = RunManager("status", False, False)
  If result = 0 Then
    MsgBox "BOMBLINK server is running.", vbInformation, "BOMBLINK"
  ElseIf result = 3 Then
    MsgBox "BOMBLINK server is stopped.", vbInformation, "BOMBLINK"
  End If
End Sub
Sub AutoStart(enable)
  Dim shortcutPath, target, link, args
  shortcutPath = sh.SpecialFolders("Startup") & "\BOMBLINK Multiplayer.lnk"
  target = sh.ExpandEnvironmentStrings("%SystemRoot%") & "\System32\wscript.exe"
  args = Quoted(root & "\Start_Background.vbs")
  If fs.FileExists(shortcutPath) Then
    Set link = sh.CreateShortcut(shortcutPath)
    If LCase(link.Arguments) <> LCase(args) Then
      MsgBox "An existing BOMBLINK startup shortcut points to another folder.", vbExclamation, "BOMBLINK"
      Exit Sub
    End If
  End If
  If enable Then
    If RunManager("start", False, False) <> 0 Then Exit Sub
    Set link = sh.CreateShortcut(shortcutPath)
    link.TargetPath = target
    link.Arguments = args
    link.WorkingDirectory = root
    link.Description = "Start BOMBLINK multiplayer at Windows sign-in"
    link.Save
    MsgBox "BOMBLINK will start when you sign in to Windows.", vbInformation, "BOMBLINK"
  Else
    If fs.FileExists(shortcutPath) Then fs.DeleteFile shortcutPath
    MsgBox "Automatic startup disabled. A running server stays active.", vbInformation, "BOMBLINK"
  End If
End Sub

Dim nodePath, uploadCommand, uploadResult
nodePath = FindNode()
If nodePath = "" Then
  MsgBox "Node.js 20 or later is required.", vbExclamation, "BOMBLINK"
  WScript.Quit 1
End If
uploadCommand = Quoted(nodePath) & " " & Quoted(root & "\desktop\upload-github.mjs") & " & pause"
uploadResult = sh.Run("cmd.exe /d /s /c " & Chr(34) & uploadCommand & Chr(34), 1, True)
