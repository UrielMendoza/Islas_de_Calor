<?xml version="1.0" encoding="UTF-8"?>
<StyledLayerDescriptor xmlns="http://www.opengis.net/sld" xmlns:sld="http://www.opengis.net/sld" xmlns:ogc="http://www.opengis.net/ogc" xmlns:gml="http://www.opengis.net/gml" version="1.0.0">
  <UserLayer>
    <sld:LayerFeatureConstraints><sld:FeatureTypeConstraint/></sld:LayerFeatureConstraints>
    <sld:UserStyle>
      <sld:Name>LST_2022</sld:Name>
      <sld:Title>LST (°C) · paleta GEE 10–45</sld:Title>
      <sld:FeatureTypeStyle>
        <sld:Rule>
          <sld:RasterSymbolizer>
            <sld:ChannelSelection><sld:GrayChannel><sld:SourceChannelName>1</sld:SourceChannelName></sld:GrayChannel></sld:ChannelSelection>
            <sld:ColorMap type="ramp">
              <sld:ColorMapEntry color="#0000ff" quantity="10.0" label="10.00 °C" opacity="1"/>
              <sld:ColorMapEntry color="#04824b" quantity="18.75" label="18.75 °C" opacity="1"/>
              <sld:ColorMapEntry color="#ffff00" quantity="27.5" label="27.50 °C" opacity="1"/>
              <sld:ColorMapEntry color="#ffae00" quantity="36.25" label="36.25 °C" opacity="1"/>
              <sld:ColorMapEntry color="#ff0000" quantity="45.0" label="45.00 °C" opacity="1"/>
            </sld:ColorMap>
          </sld:RasterSymbolizer>
        </sld:Rule>
      </sld:FeatureTypeStyle>
    </sld:UserStyle>
  </UserLayer>
</StyledLayerDescriptor>
