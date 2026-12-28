(() => {
  const paths = {
    home:'M3 10 12 3l9 7v9a2 2 0 0 1-2 2h-4v-7H9v7H5a2 2 0 0 1-2-2Z',
    book:'M12 6C8 3 5 4 2 4v15c3-1 7-1 10 1 3-2 7-2 10-1V4c-3 0-6-1-10 2v14',
    books:'M4 4v16M8 4v16M13 5l4-1 4 15-4 1z',
    bookmark:'M7 3h10q2 0 2 2v16l-7-5-7 5V5q0-2 2-2Z',
    star:'m12 2.5 3 6 6.7 1-4.9 4.7 1.2 6.7-6-3.2-6 3.2 1.2-6.7-4.9-4.7 6.7-1Z',
    chart:'M4 20v-6h3v6ZM10.5 20V4h3v16ZM17 20V9h3v11Z',
    volume:'M3 9h4l5-4v14l-5-4H3ZM16 9q3 3 0 6M19 5q6 7 0 14',
    mute:'M3 9h4l5-4v14l-5-4H3ZM16 9l6 6m0-6-6 6',
    gear:'M9.7 2.5h4.6l.5 2.4 2.1 1.2 2.3-.7 2.3 4-1.8 1.7v2l1.8 1.6-2.3 4-2.3-.8-2.1 1.2-.5 2.4H9.7l-.5-2.4-2.1-1.2-2.3.8-2.3-4 1.8-1.6v-2L2.5 9.4l2.3-4 2.3.7 2.1-1.2ZM15.2 12a3.2 3.2 0 1 1-6.4 0 3.2 3.2 0 1 1 6.4 0',
    close:'M6 6l12 12M6 18 18 6', right:'m9 6 6 6-6 6', left:'m15 6-6 6 6 6', down:'m6 9 6 6 6-6',
    back:'M20 12H4m7-7-7 7 7 7',forward:'M4 12h16m-7-7 7 7-7 7',
    exit:'M10 3H4v18h6M9 12h12l-5-5m5 5-5 5',
    swap:'M3 8h17l-4-4M21 16H4l4 4', play:'M7 4.5q0-1.5 1.5-.6L21 12 8.5 20.1Q7 21 7 19.5Z',
    replay:'M3.3 10a9 9 0 1 1 1.4 7M3 4v6h6M12 7v5l3 2',
    target:'M21 12a9 9 0 1 1-9-9m4 9a4 4 0 1 1-4-4m0 4 9-9m-4 0v4h4',
    grid:'M4 4h6v6H4zM14 4h6v6h-6ZM4 14h6v6H4zM14 14h6v6h-6Z',
    flag:'M5 22V4m0 0c5-5 8 4 15 0v10c-6 4-10-5-15 0',
    check:'m4 12 5 5L20 6',search:'M17 10.5a6.5 6.5 0 1 1-13 0 6.5 6.5 0 1 1 13 0Zm-1.5 5 5 5',
    clock:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M12 6v6l4 2',
    edit:'m4 15 12-12 5 5-12 12-6 1Zm10-10 5 5',
    ear:'M3 15v-3a9 9 0 0 1 18 0v3M3 13q5-2 5 1v5q0 3-5 1Zm18 0q-5-2-5 1v5q0 3 5 1Z',
    bolt:'m14 2-11 12h8l-1 8 11-13h-8Z', stop:'M5 5h14v14H5Z',
    download:'M4 16v5h16v-5M12 3v13l5-5m-5 5-5-5',upload:'M4 16v5h16v-5M12 16V3l5 5m-5-5-5 5',
    list:'M8 5h13M8 12h13M8 19h13M3 5h.4M3 12h.4M3 19h.4',
    fire:'M12 22c-6 0-9-5-7-11q2 3 4 3C7 8 14 6 12 2q6 3 5 9l2-2c3 5 1 13-7 13Z',
    reset:'M4 10a8.5 8.5 0 1 1 1 7M4 4v6h6',
    eye:'M2 12Q12-4 22 12 12 28 2 12Zm13 0a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
    layers:'m12 3 10 5-10 5L2 8ZM2 12l10 5 10-5M2 16l10 5 10-5',
    cup:'M7 3h10v6a5 5 0 0 1-10 0ZM7 5H3q0 8 5 6m9-6h4q0 8-5 6M12 14v6m-5 1h10'
  };
  window.icon=(name,size=21,fill=false)=>'<svg aria-hidden="true" width="'+size+'" height="'+size+'" viewBox="0 0 24 24" fill="'+(fill?'currentColor':'none')+'" stroke="currentColor" stroke-width="1.95" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[name]+'"/></svg>';
})();
