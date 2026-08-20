local visible = false

local function setVisible(state)
  visible = state
  SetNuiFocus(state, state)
  SendNUIMessage({
    action = 'setVisible',
    data = state,
  })
end

RegisterCommand(Config.OpenCommand, function()
  setVisible(not visible)
end, false)

RegisterNUICallback('close', function(_, cb)
  setVisible(false)
  cb({ ok = true })
end)
