// Host-side entry points: a header button and a menu entry that open the Goals & Calendar view.
PluginAPI.registerHeaderButton({
  id: 'goals-calendar-open',
  label: 'Goals & Calendar',
  icon: 'flag',
  onClick: function () {
    PluginAPI.showIndexHtmlAsView();
  },
});

PluginAPI.registerMenuEntry({
  label: 'Goals & Calendar',
  icon: 'flag',
  onClick: function () {
    PluginAPI.showIndexHtmlAsView();
  },
});
